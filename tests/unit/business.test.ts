import { afterEach, describe, expect, it, vi } from "vitest";
import { formatMoney } from "@/lib/format";
import { taxIdCaption } from "@/lib/issuer";
import { slugify } from "@/lib/slug";
import { addDaysToKey, addMinutesToInputValue } from "@/lib/time";
import { isTrustedUploadUrl } from "@/lib/uploads";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("formatMoney", () => {
  it("formats each currency in its home style", () => {
    expect(formatMoney("123456.5", "INR")).toBe("₹1,23,456.50");
    expect(formatMoney(123456.5, "USD")).toBe("$123,456.50");
    expect(formatMoney("12.3", "GBP")).toBe("£12.30");
  });

  it("treats junk as zero", () => {
    expect(formatMoney("abc", "INR")).toBe("₹0.00");
    expect(formatMoney(null)).toBe("₹0.00");
  });
});

describe("date helpers", () => {
  it("adds days across month and year ends", () => {
    expect(addDaysToKey("2026-10-23", 14)).toBe("2026-11-06");
    expect(addDaysToKey("2026-12-25", 10)).toBe("2027-01-04");
  });

  it("adds service duration to a datetime-local value", () => {
    expect(addMinutesToInputValue("2026-10-23T09:30", 90)).toBe(
      "2026-10-23T11:00",
    );
    expect(addMinutesToInputValue("2026-10-23T23:30", 60)).toBe(
      "2026-10-24T00:30",
    );
    expect(addMinutesToInputValue("not a date", 30)).toBe("not a date");
  });
});

describe("business identity helpers", () => {
  it("captions the tax registration", () => {
    expect(taxIdCaption("GST")).toBe("GSTIN");
    expect(taxIdCaption("VAT")).toBe("VAT no.");
  });

  it("slugifies service names", () => {
    expect(slugify("Deep Home Cleaning!")).toBe("deep-home-cleaning");
    expect(slugify("  Café — Brunch  ")).toBe("cafe-brunch");
  });

  it("only trusts logos in the branding folder on Cloudinary", () => {
    vi.stubEnv("NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME", "demo");
    expect(
      isTrustedUploadUrl(
        "https://res.cloudinary.com/demo/image/upload/v1/leadflow/branding/logo.png",
        "leadflow/branding",
      ),
    ).toBe(true);
    expect(
      isTrustedUploadUrl(
        "https://res.cloudinary.com/demo/image/upload/v1/leadflow/customers/x/logo.png",
        "leadflow/branding",
      ),
    ).toBe(false);
    expect(
      isTrustedUploadUrl(
        "https://evil.test/leadflow/branding/logo.png",
        "leadflow/branding",
      ),
    ).toBe(false);
  });
});
