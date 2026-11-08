import { describe, expect, it } from "vitest";
import {
  businessDayKey,
  businessDayRange,
  isMonthKey,
  parseBusinessDateTime,
  shiftMonthKey,
  toBusinessInputValue,
} from "@/lib/time";

describe("parseBusinessDateTime", () => {
  it("reads datetime-local input as business (IST) wall-clock time", () => {
    expect(parseBusinessDateTime("2026-10-23T14:30")?.toISOString()).toBe(
      "2026-10-23T09:00:00.000Z",
    );
  });

  it("rejects malformed input", () => {
    expect(parseBusinessDateTime("23/10/2026 14:30")).toBeNull();
    expect(parseBusinessDateTime("")).toBeNull();
  });

  it("round-trips with the input prefill, so an unchanged reschedule keeps its time", () => {
    const stored = new Date("2026-10-23T09:00:00.000Z");
    const prefill = toBusinessInputValue(stored);
    expect(prefill).toBe("2026-10-23T14:30");
    expect(parseBusinessDateTime(prefill)?.getTime()).toBe(stored.getTime());
  });
});

describe("business days", () => {
  it("groups an instant by its IST calendar day", () => {
    // 20:00 UTC on the 23rd is 01:30 on the 24th in India.
    expect(businessDayKey(new Date("2026-10-23T20:00:00Z"))).toBe("2026-10-24");
  });

  it("spans a whole IST day", () => {
    const range = businessDayRange("2026-10-24");
    expect(range?.start.toISOString()).toBe("2026-10-23T18:30:00.000Z");
    expect(range?.end.toISOString()).toBe("2026-10-24T18:30:00.000Z");
  });
});

describe("month keys", () => {
  it("shifts across year boundaries", () => {
    expect(shiftMonthKey("2026-12", 1)).toBe("2027-01");
    expect(shiftMonthKey("2026-01", -1)).toBe("2025-12");
  });

  it("validates the ?month= param", () => {
    expect(isMonthKey("2026-10")).toBe(true);
    expect(isMonthKey("2026-13")).toBe(false);
    expect(isMonthKey("abc")).toBe(false);
    expect(isMonthKey(undefined)).toBe(false);
  });
});
