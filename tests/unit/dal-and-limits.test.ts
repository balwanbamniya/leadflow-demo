import { beforeEach, describe, expect, it, vi } from "vitest";

const state = {
  session: null as {
    user: {
      id: string;
      role?: "owner" | "staff" | "customer" | null;
      deactivatedAt?: Date | null;
    };
  } | null,
  headersMap: new Map<string, string>(),
  counts: new Map<string, number>(),
  turnstileConfigured: false,
  turnstileSecret: undefined as string | undefined,
  uploadsEnabled: true,
  cloudinarySecret: "cloudinary_secret_123" as string | undefined,
};

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
  };
});

vi.mock("next/headers", () => ({
  headers: async () => ({
    get: (name: string) => state.headersMap.get(name.toLowerCase()) ?? null,
  }),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));

vi.mock("@/auth", () => ({
  auth: {
    api: {
      getSession: async () => state.session,
    },
  },
}));

vi.mock("@/lib/env", () => ({
  env: {
    get TURNSTILE_SECRET_KEY() {
      return state.turnstileSecret;
    },
    get CLOUDINARY_API_SECRET() {
      return state.cloudinarySecret;
    },
    NEXT_PUBLIC_CLOUDINARY_API_KEY: "key_123",
    NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME: "demo_cloud",
  },
  features: {
    get turnstile() {
      return state.turnstileConfigured;
    },
    get uploads() {
      return state.uploadsEnabled;
    },
  },
}));

vi.mock("@/lib/cloudinary", () => ({
  cloudinary: {
    utils: {
      api_sign_request: () => "signed_cloudinary_token",
    },
  },
}));

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  const { drizzleOpStubs } = await import("../helpers/fake-db");
  return { ...actual, ...drizzleOpStubs() };
});

vi.mock("@/db", () => ({
  db: {
    insert: () => ({
      values: (row: { key: string }) => ({
        onConflictDoUpdate: () => ({
          returning: async () => {
            const next = (state.counts.get(row.key) ?? 0) + 1;
            state.counts.set(row.key, next);
            return [{ count: next }];
          },
        }),
      }),
    }),
    delete: () => ({
      where: () => ({
        returning: async () => {
          const keys = [...state.counts.keys()].map((key) => ({ key }));
          state.counts.clear();
          return keys;
        },
      }),
    }),
  },
}));

import { POST as postSiteUpload } from "@/app/api/site/upload/route";
import {
  authorizeApi,
  parseId,
  requireOwner,
  requireRole,
  requireStaff,
  verifySession,
} from "@/lib/dal";
import { guardPublicSubmission } from "@/lib/public-form";
import { HONEYPOT_FIELD } from "@/lib/public-form-fields";
import {
  clientIp,
  pruneExpiredRateLimits,
  rateLimit,
  withinLimits,
} from "@/lib/rate-limit";
import { isTurnstileConfigured, verifyTurnstile } from "@/lib/turnstile";

describe("DAL authorization, rate limiting, Turnstile & public upload signing", () => {
  beforeEach(() => {
    state.session = null;
    state.headersMap.clear();
    state.counts.clear();
    state.turnstileConfigured = false;
    state.turnstileSecret = undefined;
    state.uploadsEnabled = true;
    state.cloudinarySecret = "cloudinary_secret_123";
  });

  it("authorizeApi returns 401 when unauthenticated or deactivated, 403 for wrong role, and user when allowed", async () => {
    const unauth = await authorizeApi("owner", "staff");
    expect(unauth.error?.status).toBe(401);

    state.session = {
      user: { id: "u-1", role: "staff", deactivatedAt: new Date() },
    };
    const deactivated = await authorizeApi("owner", "staff");
    expect(deactivated.error?.status).toBe(401);

    state.session = {
      user: { id: "u-2", role: "customer", deactivatedAt: null },
    };
    const forbidden = await authorizeApi("owner", "staff");
    expect(forbidden.error?.status).toBe(403);

    const allowed = await authorizeApi("customer");
    expect(allowed).toEqual({
      user: { id: "u-2", role: "customer", deactivatedAt: null },
    });
  });

  it("verifySession, requireRole, requireStaff, requireOwner, and parseId enforce redirects and 404s", async () => {
    await expect(verifySession()).rejects.toThrow("REDIRECT:/login");

    state.session = {
      user: { id: "u-deact", role: "staff", deactivatedAt: new Date() },
    };
    await expect(verifySession()).rejects.toThrow(
      "REDIRECT:/login?error=deactivated",
    );

    state.session = {
      user: { id: "u-cust", role: "customer", deactivatedAt: null },
    };
    await expect(requireStaff()).rejects.toThrow("REDIRECT:/customer-portal");

    state.session = {
      user: { id: "u-staff", role: "staff", deactivatedAt: null },
    };
    await expect(requireOwner()).rejects.toThrow("REDIRECT:/dashboard");
    await expect(requireStaff()).resolves.toEqual(state.session.user);

    state.session = {
      user: { id: "u-none", role: null, deactivatedAt: null },
    };
    await expect(requireRole("owner")).rejects.toThrow("NOT_FOUND");

    const validUuid = "00000000-0000-4000-8000-000000000001";
    expect(parseId(validUuid)).toBe(validUuid);
    expect(() => parseId("not-a-uuid")).toThrow("NOT_FOUND");
  });

  it("rateLimit, withinLimits, clientIp, verifyTurnstile, and guardPublicSubmission block spam", async () => {
    state.headersMap.set("x-forwarded-for", "203.0.113.5, 10.0.0.1");
    await expect(clientIp()).resolves.toBe("203.0.113.5");
    state.headersMap.clear();
    state.headersMap.set("x-real-ip", "198.51.100.7");
    await expect(clientIp()).resolves.toBe("198.51.100.7");

    await expect(
      rateLimit("login:ip:1", { limit: 2, windowSeconds: 60 }),
    ).resolves.toBe(true);
    await expect(
      rateLimit("login:ip:1", { limit: 2, windowSeconds: 60 }),
    ).resolves.toBe(true);
    await expect(
      rateLimit("login:ip:1", { limit: 2, windowSeconds: 60 }),
    ).resolves.toBe(false);

    await expect(
      withinLimits([{ key: "k1", limit: 1, windowSeconds: 60 }]),
    ).resolves.toBe(true);
    await expect(
      withinLimits([{ key: "k1", limit: 1, windowSeconds: 60 }]),
    ).resolves.toBe(false);

    // Honeypot filled -> blocked
    const honeyForm = new FormData();
    honeyForm.set(HONEYPOT_FIELD, "bot-value");
    await expect(guardPublicSubmission(honeyForm, "quote")).resolves.toMatch(
      /Something went wrong/,
    );

    // Turnstile configured -> missing token fails, valid token passes
    state.turnstileConfigured = true;
    state.turnstileSecret = "turnstile_secret";
    expect(isTurnstileConfigured()).toBe(true);
    await expect(verifyTurnstile(null, "127.0.0.1")).resolves.toBe(false);

    const cleanForm = new FormData();
    await expect(guardPublicSubmission(cleanForm, "quote")).resolves.toMatch(
      /security check/,
    );

    // Valid submission passes when Turnstile is unconfigured
    state.turnstileConfigured = false;
    await expect(
      guardPublicSubmission(cleanForm, "quote-pass"),
    ).resolves.toBeNull();

    // Prune expired rate-limit windows
    await expect(pruneExpiredRateLimits()).resolves.toBeGreaterThan(0);
  });

  it("POST /api/site/upload enforces feature flag, rate limits, and folder validation", async () => {
    const req = (body: unknown) =>
      new Request("https://example.com/api/site/upload", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });

    state.uploadsEnabled = false;
    expect((await postSiteUpload(req({}))).status).toBe(503);
    state.uploadsEnabled = true;

    const existingFolder =
      "leadflow/public-intake/00000000-0000-4000-8000-000000000099";
    const resReuse = await postSiteUpload(req({ folder: existingFolder }));
    expect(resReuse.status).toBe(200);
    await expect(resReuse.json()).resolves.toMatchObject({
      signature: "signed_cloudinary_token",
      folder: existingFolder,
      cloudName: "demo_cloud",
    });

    const resNew = await postSiteUpload(req({ folder: "evil/../../folder" }));
    expect(resNew.status).toBe(200);
    const bodyNew = await resNew.json();
    expect(bodyNew.folder).toMatch(/^leadflow\/public-intake\/[0-9a-f-]{36}$/);
    expect(bodyNew.folder).not.toBe(existingFolder);
  });
});
