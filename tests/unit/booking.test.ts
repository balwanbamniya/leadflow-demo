import { describe, expect, it } from "vitest";
import { mergeStaffLeave, slotsForDay } from "@/lib/booking/slots";
import { buildIcs } from "@/lib/ics";
import { toE164, whatsappLink } from "@/lib/phone";

const IST = "Asia/Kolkata";
const day = "2026-10-26"; // a Monday
const at = (time: string) => new Date(`${day}T${time}:00+05:30`);
const labels = (slots: Date[]) =>
  slots.map((slot) =>
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: IST,
    }).format(slot),
  );

const rules = {
  durationMinutes: 60,
  intervalMinutes: 30,
  bufferMinutes: 0,
  capacity: 1,
  earliestStart: new Date("2026-10-01T00:00:00Z"),
  timeZone: IST,
};

describe("slotsForDay", () => {
  it("fits whole services inside each opening range", () => {
    expect(
      labels(
        slotsForDay(
          day,
          [
            { opensAt: "09:30", closesAt: "11:00" },
            { opensAt: "14:00:00", closesAt: "15:00:00" },
          ],
          [],
          [],
          rules,
        ),
      ),
    ).toEqual(["09:30", "10:00", "14:00"]);
  });

  it("skips times taken by bookings, with the buffer either side", () => {
    const slots = slotsForDay(
      day,
      [{ opensAt: "09:00", closesAt: "13:00" }],
      [{ start: at("10:00"), end: at("11:00") }],
      [],
      { ...rules, bufferMinutes: 30 },
    );
    expect(labels(slots)).toEqual(["11:30", "12:00"]);
  });

  it("allows overlaps up to the capacity", () => {
    const busy = [{ start: at("10:00"), end: at("11:00") }];
    const hours = [{ opensAt: "10:00", closesAt: "11:00" }];
    expect(slotsForDay(day, hours, busy, [], rules)).toHaveLength(0);
    expect(
      slotsForDay(day, hours, busy, [], { ...rules, capacity: 2 }),
    ).toHaveLength(1);
  });

  it("respects closures and the minimum notice", () => {
    const hours = [{ opensAt: "09:00", closesAt: "12:00" }];
    expect(
      labels(
        slotsForDay(
          day,
          hours,
          [],
          [{ start: at("09:00"), end: at("10:30") }],
          rules,
        ),
      ),
    ).toEqual(["10:30", "11:00"]);
    expect(
      labels(
        slotsForDay(day, hours, [], [], {
          ...rules,
          earliestStart: at("10:15"),
        }),
      ),
    ).toEqual(["10:30", "11:00"]);
  });

  it("merges overlapping leave for the same staff member so one person only takes 1 capacity unit", () => {
    const hours = [{ opensAt: "10:00", closesAt: "11:00" }];
    const sameStaffOverlapping = mergeStaffLeave([
      { staffId: "staff-1", start: at("09:00"), end: at("12:00") },
      { staffId: "staff-1", start: at("10:00"), end: at("13:00") },
    ]);
    expect(sameStaffOverlapping).toEqual([
      { start: at("09:00"), end: at("13:00") },
    ]);
    expect(
      slotsForDay(day, hours, sameStaffOverlapping, [], {
        ...rules,
        capacity: 2,
      }),
    ).toHaveLength(1);

    const twoDifferentStaff = mergeStaffLeave([
      { staffId: "staff-1", start: at("09:00"), end: at("12:00") },
      { staffId: "staff-2", start: at("10:00"), end: at("13:00") },
    ]);
    expect(twoDifferentStaff).toHaveLength(2);
    expect(
      slotsForDay(day, hours, twoDifferentStaff, [], {
        ...rules,
        capacity: 2,
      }),
    ).toHaveLength(0);
  });
});

describe("buildIcs", () => {
  it("writes a UTC event with escaped text", () => {
    const ics = buildIcs({
      uid: "abc",
      start: new Date("2026-10-26T05:00:00Z"),
      end: new Date("2026-10-26T06:00:00Z"),
      summary: "Shoot, studio; day",
      location: "12 Road\nBengaluru",
    });
    expect(ics).toContain("DTSTART:20261026T050000Z");
    expect(ics).toContain("SUMMARY:Shoot\\, studio; day");
    expect(ics).toContain("LOCATION:12 Road\\nBengaluru");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
});

describe("phone numbers", () => {
  it("normalises Indian numbers to E.164", () => {
    expect(toE164("098765 43210")).toBe("+919876543210");
    expect(toE164("+91 98765 43210")).toBe("+919876543210");
    expect(toE164("12345")).toBeNull();
    expect(toE164("")).toBeNull();
  });

  it("builds wa.me links from any format", () => {
    expect(whatsappLink("+91 98765 43210", "Hi there")).toBe(
      "https://wa.me/919876543210?text=Hi%20there",
    );
  });
});
