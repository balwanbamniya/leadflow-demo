import { describe, expect, it } from "vitest";
import { gridHours, placeEvents } from "@/lib/calendar-layout";
import { currencySymbol } from "@/lib/currencies";
import { googleCalendarUrl } from "@/lib/ics";

const day = "2026-10-26";
const at = (time: string) => `${day}T${time}`;

describe("gridHours", () => {
  it("follows opening hours", () => {
    expect(
      gridHours(
        [
          { opensAt: "09:30:00", closesAt: "13:00:00" },
          { opensAt: "14:00:00", closesAt: "18:30:00" },
        ],
        [],
      ),
    ).toEqual([9, 19]);
  });
  it("widens to fit bookings outside them, and falls back without hours", () => {
    expect(
      gridHours(
        [{ opensAt: "09:00:00", closesAt: "17:00:00" }],
        [
          { id: "a", start: at("07:15"), end: at("08:00") },
          { id: "b", start: at("19:00"), end: at("20:30") },
        ],
      ),
    ).toEqual([7, 21]);
    expect(gridHours([], [])).toEqual([8, 20]);
  });
});

describe("placeEvents", () => {
  it("positions by minutes from the grid start", () => {
    const [event] = placeEvents(
      [{ id: "a", start: at("10:30"), end: at("11:15") }],
      9,
      18,
    );
    expect(event).toMatchObject({
      day,
      top: 90,
      height: 45,
      lane: 0,
      lanes: 1,
    });
  });

  it("puts overlapping bookings side by side and reuses free lanes", () => {
    const placed = placeEvents(
      [
        { id: "a", start: at("10:00"), end: at("11:00") },
        { id: "b", start: at("10:30"), end: at("11:30") },
        { id: "c", start: at("11:00"), end: at("12:00") },
        { id: "d", start: at("14:00"), end: at("15:00") },
      ],
      9,
      18,
    );
    const byId = Object.fromEntries(placed.map((event) => [event.id, event]));
    expect(byId.a).toMatchObject({ lane: 0, lanes: 2 });
    expect(byId.b).toMatchObject({ lane: 1, lanes: 2 });
    expect(byId.c).toMatchObject({ lane: 0, lanes: 2 });
    expect(byId.d).toMatchObject({ lane: 0, lanes: 1 });
  });

  it("keeps very short bookings tappable and clips at the grid edge", () => {
    const [short, late] = placeEvents(
      [
        { id: "short", start: at("09:00"), end: at("09:05") },
        { id: "late", start: at("17:30"), end: at("19:00") },
      ],
      9,
      18,
    );
    expect(short.height).toBeGreaterThanOrEqual(15);
    expect(late.top + late.height).toBe(9 * 60);
  });
});

describe("googleCalendarUrl", () => {
  it("builds a prefilled event link in UTC", () => {
    const url = new URL(
      googleCalendarUrl({
        start: new Date("2026-10-26T04:30:00Z"),
        end: new Date("2026-10-26T05:30:00Z"),
        title: "Brand shoot — Asha",
        location: "12 Residency Road",
      }),
    );
    expect(url.hostname).toBe("calendar.google.com");
    expect(url.searchParams.get("action")).toBe("TEMPLATE");
    expect(url.searchParams.get("dates")).toBe(
      "20261026T043000Z/20261026T053000Z",
    );
    expect(url.searchParams.get("text")).toBe("Brand shoot — Asha");
    expect(url.searchParams.get("location")).toBe("12 Residency Road");
  });
});

describe("currencySymbol", () => {
  it("reads the short symbol from the currency list", () => {
    expect(currencySymbol("INR")).toBe("₹");
    expect(currencySymbol("AUD")).toBe("A$");
    expect(currencySymbol("XYZ")).toBe("XYZ");
  });
});
