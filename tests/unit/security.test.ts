import { createHmac } from "node:crypto";
import Razorpay from "razorpay";
import { validatePaymentVerification } from "razorpay/dist/utils/razorpay-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { postLoginPath } from "@/lib/redirects";
import { isTrustedUpload, isTrustedUploadUrl } from "@/lib/uploads";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("postLoginPath", () => {
  it("returns to the captured path inside the role's own area", () => {
    expect(postLoginPath("/invoices/abc?x=1", "owner")).toBe(
      "/invoices/abc?x=1",
    );
    expect(postLoginPath("/customer-portal/invoices", "customer")).toBe(
      "/customer-portal/invoices",
    );
  });

  it("never redirects off-site", () => {
    expect(postLoginPath("https://evil.test", "owner")).toBe("/dashboard");
    expect(postLoginPath("//evil.test", "owner")).toBe("/dashboard");
    expect(postLoginPath("/\\evil.test", "customer")).toBe("/customer-portal");
  });

  it("keeps each role out of the other's area", () => {
    expect(postLoginPath("/dashboard", "customer")).toBe("/customer-portal");
    expect(postLoginPath("/customer-portal", "staff")).toBe("/dashboard");
  });
});

describe("Razorpay signatures", () => {
  const secret = "test_secret";

  it("accepts a checkout signature over order_id|payment_id", () => {
    const signature = createHmac("sha256", secret)
      .update("order_123|pay_456")
      .digest("hex");
    expect(
      validatePaymentVerification(
        { order_id: "order_123", payment_id: "pay_456" },
        signature,
        secret,
      ),
    ).toBe(true);
    // The same signature can't vouch for a different payment.
    expect(
      validatePaymentVerification(
        { order_id: "order_123", payment_id: "pay_789" },
        signature,
        secret,
      ),
    ).toBe(false);
  });

  it("validates webhooks against the raw body", () => {
    const body = JSON.stringify({ event: "payment.captured" });
    const signature = createHmac("sha256", secret).update(body).digest("hex");
    expect(Razorpay.validateWebhookSignature(body, signature, secret)).toBe(
      true,
    );
    expect(
      Razorpay.validateWebhookSignature(`${body} `, signature, secret),
    ).toBe(false);
  });
});

describe("isTrustedUpload", () => {
  const folder = "leadflow/customers/abc";

  it("accepts files in the signed folder on Cloudinary", () => {
    vi.stubEnv("NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME", "demo");
    expect(
      isTrustedUpload(
        "https://res.cloudinary.com/demo/image/upload/v1/leadflow/customers/abc/brief.pdf",
        `${folder}/brief`,
        folder,
      ),
    ).toBe(true);
  });

  it("rejects other hosts, other cloud names, and other folders", () => {
    vi.stubEnv("NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME", "demo");
    expect(
      isTrustedUpload("https://evil.test/brief.pdf", `${folder}/brief`, folder),
    ).toBe(false);
    expect(
      isTrustedUpload(
        "https://res.cloudinary.com/other-cloud/image/upload/v1/leadflow/customers/abc/brief.pdf",
        `${folder}/brief`,
        folder,
      ),
    ).toBe(false);
    expect(
      isTrustedUpload(
        "https://res.cloudinary.com/demo/image/upload/v1/x.pdf",
        "leadflow/customers/other/x",
        folder,
      ),
    ).toBe(false);
  });

  it("fails closed when NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME is unset", () => {
    vi.stubEnv("NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME", "");
    expect(
      isTrustedUpload(
        "https://res.cloudinary.com/demo/image/upload/v1/leadflow/customers/abc/brief.pdf",
        `${folder}/brief`,
        folder,
      ),
    ).toBe(false);
    expect(
      isTrustedUploadUrl(
        "https://res.cloudinary.com/demo/image/upload/v1/leadflow/branding/logo.png",
        "leadflow/branding",
      ),
    ).toBe(false);
  });
});

const mockActor = {
  id: "owner-1",
  email: "owner@demo.com",
  role: "owner" as const,
};
const mockTargetMember = {
  id: "staff-1",
  email: "staff@demo.com",
  role: "staff" as const,
  deactivatedAt: null,
};

vi.mock("@/lib/dal", () => ({
  requireRole: async () => mockActor,
  requireOwner: async () => mockActor,
}));

vi.mock("@/auth", () => ({
  auth: {
    api: {
      changePassword: vi.fn(async () => ({})),
    },
  },
}));

vi.mock("@/db", () => ({
  db: {
    query: {
      user: {
        findFirst: async () => mockTargetMember,
      },
    },
  },
}));

describe("public demo mode guard (DEMO_SEED=1)", () => {
  it("blocks password changes for @demo.com accounts when DEMO_SEED=1", async () => {
    vi.stubEnv("DEMO_SEED", "1");
    const { changePassword } = await import("@/actions/account");
    const fd = new FormData();
    fd.set("currentPassword", "demo1234");
    fd.set("newPassword", "newpass1234");
    fd.set("confirmPassword", "newpass1234");

    await expect(changePassword({}, fd)).resolves.toEqual({
      error: "Password changes are disabled in the public demo.",
    });
  });

  it("blocks role changes and deactivation of @demo.com team members when DEMO_SEED=1", async () => {
    vi.stubEnv("DEMO_SEED", "1");
    const { changeTeamRole, deactivateTeamMember } = await import(
      "@/actions/staff"
    );

    await expect(
      changeTeamRole("staff-1", "owner", {}, new FormData()),
    ).resolves.toEqual({
      error: "Demo team accounts cannot be modified in the public demo.",
    });

    await expect(
      deactivateTeamMember("staff-1", {}, new FormData()),
    ).resolves.toEqual({
      error: "Demo team accounts cannot be deactivated in the public demo.",
    });
  });
});
