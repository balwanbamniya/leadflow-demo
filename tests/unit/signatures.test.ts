import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

const resendVerifyMock = vi.fn();

vi.mock("@/lib/email", () => ({
  isEmailConfigured: () => Boolean(process.env.RESEND_API_KEY),
  getResendClient: () => ({
    webhooks: {
      verify: (...args: unknown[]) => resendVerifyMock(...args),
    },
  }),
  sendEmail: vi.fn(),
}));

import {
  inboxAddress,
  isInboundEmailConfigured,
  replyAddress,
  verifyResendWebhook,
} from "@/lib/channels/email";
import { verifyMetaSignature } from "@/lib/channels/whatsapp";

afterEach(() => {
  vi.unstubAllEnvs();
  resendVerifyMock.mockReset();
});

describe("verifyMetaSignature", () => {
  const secret = "meta_app_secret_test";
  const rawBody = JSON.stringify({ object: "whatsapp_business_account" });

  it("accepts a valid sha256 HMAC signature", () => {
    vi.stubEnv("WHATSAPP_APP_SECRET", secret);
    const digest = createHmac("sha256", secret).update(rawBody).digest("hex");
    expect(verifyMetaSignature(rawBody, `sha256=${digest}`)).toBe(true);
  });

  it("rejects tampered bodies, wrong lengths, missing prefix, or missing secret", () => {
    vi.stubEnv("WHATSAPP_APP_SECRET", secret);
    const digest = createHmac("sha256", secret).update(rawBody).digest("hex");

    expect(verifyMetaSignature(`${rawBody} `, `sha256=${digest}`)).toBe(false);
    expect(verifyMetaSignature(rawBody, "sha256=deadbeef")).toBe(false);
    expect(verifyMetaSignature(rawBody, digest)).toBe(false);
    expect(verifyMetaSignature(rawBody, null)).toBe(false);

    vi.stubEnv("WHATSAPP_APP_SECRET", "");
    expect(verifyMetaSignature(rawBody, `sha256=${digest}`)).toBe(false);
  });
});

describe("verifyResendWebhook & inbound email helpers", () => {
  const validHeaders = new Headers({
    "svix-id": "msg_123",
    "svix-timestamp": "1730000000",
    "svix-signature": "v1,sig_abc",
  });

  it("returns null when secret, headers, or RESEND_API_KEY are missing", () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_123");
    vi.stubEnv("RESEND_WEBHOOK_SECRET", "");
    vi.stubEnv("INBOUND_EMAIL_DOMAIN", "");
    expect(verifyResendWebhook("{}", validHeaders)).toBeNull();

    vi.stubEnv("RESEND_WEBHOOK_SECRET", "whsec_test");
    vi.stubEnv("INBOUND_EMAIL_DOMAIN", "inbox.acme.test");
    expect(verifyResendWebhook("{}", new Headers())).toBeNull();

    vi.stubEnv("RESEND_API_KEY", "");
    expect(verifyResendWebhook("{}", validHeaders)).toBeNull();
  });

  it("verifies valid Svix payloads and returns null when verification throws", () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_123");
    vi.stubEnv("RESEND_WEBHOOK_SECRET", "whsec_test");
    vi.stubEnv("INBOUND_EMAIL_DOMAIN", "inbox.acme.test");

    expect(isInboundEmailConfigured()).toBe(true);
    expect(replyAddress("tok_1")).toBe("reply+tok_1@inbox.acme.test");
    expect(inboxAddress()).toBe("hello@inbox.acme.test");

    const fakeEvent = {
      type: "email.received",
      created_at: "2026-11-04T00:00:00Z",
      data: {
        email_id: "em_1",
        from: "Asha <asha@example.com>",
        to: ["hello@inbox.acme.test"],
        subject: "Quote",
        message_id: "<msg1@example.com>",
      },
    };
    resendVerifyMock.mockReturnValueOnce(fakeEvent);

    expect(
      verifyResendWebhook('{"type":"email.received"}', validHeaders),
    ).toEqual(fakeEvent);
    expect(resendVerifyMock).toHaveBeenCalledWith({
      payload: '{"type":"email.received"}',
      headers: {
        id: "msg_123",
        timestamp: "1730000000",
        signature: "v1,sig_abc",
      },
      webhookSecret: "whsec_test",
    });

    resendVerifyMock.mockImplementationOnce(() => {
      throw new Error("Invalid signature");
    });
    expect(
      verifyResendWebhook('{"type":"email.received"}', validHeaders),
    ).toBeNull();
  });
});
