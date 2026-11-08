import { beforeEach, describe, expect, it, vi } from "vitest";
import { appointments, services, timeOff } from "@/db/schema";
import { todayKey } from "@/lib/time";
import { type Condition, flattenConditions } from "../helpers/fake-db";

const state = {
  busyRows: [] as { start: Date; end: Date }[],
  timeOffRows: [] as { start: Date; end: Date; staffId: string | null }[],
  service: null as {
    id: string;
    name: string;
    durationMinutes: number;
    isActive: boolean;
    isBookable: boolean;
  } | null,
};

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  const { drizzleOpStubs } = await import("../helpers/fake-db");
  return { ...actual, ...drizzleOpStubs() };
});

vi.mock("@/lib/business", () => ({
  getBusinessSettings: async () => ({
    maxAdvanceDays: 2,
    bufferMinutes: 0,
    slotIntervalMinutes: 60,
    concurrentBookings: 1,
    minNoticeHours: 0,
  }),
  getBusinessHours: async () =>
    [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
      weekday,
      opensAt: "09:00",
      closesAt: "12:00",
    })),
}));

vi.mock("@/db", () => ({
  db: {
    select: () => ({
      from: (table: unknown) => {
        if (table === appointments) {
          return {
            where: async () => state.busyRows,
          };
        }
        if (table === timeOff) {
          return {
            leftJoin: () => ({
              where: async () => state.timeOffRows,
            }),
          };
        }
        return { where: async () => [] };
      },
    }),
    query: {
      services: {
        findFirst: async ({ where }: { where: Condition }) => {
          const conds = flattenConditions(where);
          const id = conds.find(
            (c) => c.op === "eq" && c.col === services.id,
          )?.val;
          if (
            state.service &&
            state.service.id === id &&
            state.service.isActive &&
            state.service.isBookable
          ) {
            return state.service;
          }
          return null;
        },
      },
    },
  },
}));

import { GET as availabilityRouteGet } from "@/app/api/site/availability/route";
import { getAvailability, isSlotAvailable } from "@/lib/booking/availability";
import { addDaysToKey, parseBusinessDateTime } from "@/lib/time";

describe("booking availability & /api/site/availability route", () => {
  beforeEach(() => {
    state.busyRows = [];
    state.timeOffRows = [];
    state.service = null;
  });

  it("computes bookable slots across the horizon and blocks appointments and closures", async () => {
    const tomorrow = addDaysToKey(todayKey(), 1);
    const slot9am = parseBusinessDateTime(`${tomorrow}T09:00`) as Date;
    const slot10am = parseBusinessDateTime(`${tomorrow}T10:00`) as Date;
    const slot11am = parseBusinessDateTime(`${tomorrow}T11:00`) as Date;

    // Book 09:00–10:00 tomorrow and add staff leave 10:00–11:00
    state.busyRows = [{ start: slot9am, end: slot10am }];
    state.timeOffRows = [
      { start: slot10am, end: slot11am, staffId: "staff-1" },
    ];

    const days = await getAvailability(60);
    expect(days.length).toBeGreaterThanOrEqual(1);
    const tomorrowEntry = days.find((d) => d.day === tomorrow);
    expect(tomorrowEntry?.slots).not.toContain(slot9am.toISOString());
    expect(tomorrowEntry?.slots).not.toContain(slot10am.toISOString());
    expect(tomorrowEntry?.slots).toContain(slot11am.toISOString());

    // isSlotAvailable checks a single start time
    await expect(isSlotAvailable(60, slot9am)).resolves.toBe(false);
    await expect(isSlotAvailable(60, slot11am)).resolves.toBe(true);
    await expect(
      isSlotAvailable(60, new Date("2099-01-01T10:00:00Z")),
    ).resolves.toBe(false);
  });

  it("serves bookable days via GET /api/site/availability and validates serviceId", async () => {
    const badId = await availabilityRouteGet(
      new Request(
        "http://localhost/api/site/availability?serviceId=not-a-uuid",
      ),
    );
    expect(badId.status).toBe(400);

    const svcId = "00000000-0000-4000-8000-000000000099";
    const missing = await availabilityRouteGet(
      new Request(`http://localhost/api/site/availability?serviceId=${svcId}`),
    );
    expect(missing.status).toBe(404);

    state.service = {
      id: svcId,
      name: "Consultation",
      durationMinutes: 60,
      isActive: true,
      isBookable: true,
    };
    const okRes = await availabilityRouteGet(
      new Request(`http://localhost/api/site/availability?serviceId=${svcId}`),
    );
    expect(okRes.status).toBe(200);
    const body = (await okRes.json()) as { days: unknown[] };
    expect(Array.isArray(body.days)).toBe(true);
  });
});
