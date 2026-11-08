import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("integrations without credentials", () => {
  it("email reports not-configured instead of throwing", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const { isEmailConfigured, sendEmail } = await import("@/lib/email");
    expect(isEmailConfigured()).toBe(false);
    await expect(
      sendEmail({
        to: "someone@example.test",
        subject: "Hello",
        react: createElement("p", null, "Hi"),
      }),
    ).resolves.toEqual({ ok: false, error: "Email is not configured" });
  });

  it("Razorpay can be imported and checked without keys", async () => {
    vi.stubEnv("RAZORPAY_KEY_ID", "");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "");
    const { getRazorpay, isRazorpayConfigured, toPaise } = await import(
      "@/lib/razorpay"
    );
    expect(isRazorpayConfigured()).toBe(false);
    expect(() => getRazorpay()).toThrow("Razorpay is not configured");
    expect(toPaise("1180.10")).toBe(118010);
  });

  it("WhatsApp reports not-configured instead of pretending to send", async () => {
    vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "");
    vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "");
    const { isWhatsAppConfigured, sendWhatsAppText } = await import(
      "@/lib/channels/whatsapp"
    );
    expect(isWhatsAppConfigured()).toBe(false);
    await expect(sendWhatsAppText("+919876543210", "Hello")).resolves.toEqual({
      ok: false,
      error:
        "WhatsApp Business API is not configured. Add WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN in your environment.",
    });
  });
});
