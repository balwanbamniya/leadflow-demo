import { describe, expect, it } from "vitest";
import { getFeatures, parseEnv } from "@/lib/env";

const baseValidEnv: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  DATABASE_URL: "postgres://user:pass@localhost:5432/leadflow",
  BETTER_AUTH_SECRET: "a-very-long-secret-at-least-32-chars",
};

describe("parseEnv", () => {
  it("accepts minimal required env and fills defaults", () => {
    const parsed = parseEnv({
      ...baseValidEnv,
      RAZORPAY_KEY_ID: "   ",
      RAZORPAY_KEY_SECRET: "",
    });
    expect(parsed.BETTER_AUTH_URL).toBe("http://localhost:3000");
    expect(parsed.OPENAI_MODEL).toBe("gpt-4o-mini");
    expect(parsed.WHATSAPP_API_VERSION).toBe("v23.0");
    expect(parsed.RAZORPAY_KEY_ID).toBeUndefined();
    expect(getFeatures(parsed)).toEqual({
      razorpay: false,
      uploads: false,
      ai: false,
      email: false,
      inboundEmail: false,
      whatsapp: false,
      turnstile: false,
      cron: false,
    });
  });

  it("rejects missing DATABASE_URL or short secrets", () => {
    expect(() =>
      parseEnv({
        NODE_ENV: "test",
        BETTER_AUTH_SECRET: "a-very-long-secret-at-least-32-chars",
      }),
    ).toThrow(/DATABASE_URL/);

    expect(() =>
      parseEnv({
        ...baseValidEnv,
        BETTER_AUTH_SECRET: "too-short",
      }),
    ).toThrow(/BETTER_AUTH_SECRET/);

    expect(() =>
      parseEnv({
        ...baseValidEnv,
        CRON_SECRET: "short",
      }),
    ).toThrow(/CRON_SECRET/);
  });

  it("rejects half-configured credential pairs", () => {
    expect(() =>
      parseEnv({
        ...baseValidEnv,
        RAZORPAY_KEY_ID: "rzp_test_123",
      }),
    ).toThrow(/RAZORPAY_KEY_SECRET is required when RAZORPAY_KEY_ID is set/);

    expect(() =>
      parseEnv({
        ...baseValidEnv,
        CLOUDINARY_API_SECRET: "secret",
        NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME: "demo",
      }),
    ).toThrow(
      /NEXT_PUBLIC_CLOUDINARY_API_KEY is required when CLOUDINARY_API_SECRET is set/,
    );

    expect(() =>
      parseEnv({
        ...baseValidEnv,
        INBOUND_EMAIL_DOMAIN: "inbox.acme.test",
      }),
    ).toThrow(
      /RESEND_WEBHOOK_SECRET is required when INBOUND_EMAIL_DOMAIN is set/,
    );
  });
});
