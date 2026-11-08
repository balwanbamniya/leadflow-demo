import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appointments, files, leads, quotes, services } from "@/db/schema";
import { type Condition, flattenConditions } from "../helpers/fake-db";

const mocks = {
  guardPublicSubmission: vi.fn<(...args: unknown[]) => Promise<string | null>>(
    async () => null,
  ),
  isSlotAvailable: vi.fn<(...args: unknown[]) => Promise<boolean>>(
    async () => true,
  ),
  findOrCreateCustomer: vi.fn(async () => ({ id: "cust-1" })),
  findCustomerByContact: vi.fn<
    (...args: unknown[]) => Promise<{ id: string } | null>
  >(async () => ({ id: "cust-1" })),
  sendEmail: vi.fn(async () => ({ ok: true })),
  notifyTeam: vi.fn(async () => undefined),
  logActivity: vi.fn(async () => undefined),
  overlappingCount: 1,
};

const store = {
  services: new Map<
    string,
    {
      id: string;
      name: string;
      durationMinutes: number;
      isActive: boolean;
      isBookable: boolean;
    }
  >(),
  quotes: new Map<
    string,
    {
      id: string;
      quoteNumber: string;
      publicToken: string;
      status: string;
      validUntil: string | null;
      leadId: string | null;
      customer: { userId: string | null; name: string } | null;
    }
  >(),
  leads: new Map<
    string,
    {
      id: string;
      publicToken: string;
      name: string;
      email: string | null;
      status: string;
    }
  >(),
  appointments: new Map<
    string,
    {
      id: string;
      leadId: string | null;
      serviceType: string;
      startTime: Date;
      status: string;
      staffId: string | null;
    }
  >(),
  deletedIds: [] as string[],
};

vi.mock("next/cache", () => ({
  updateTag: vi.fn(),
}));

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  const { drizzleOpStubs } = await import("../helpers/fake-db");
  return { ...actual, ...drizzleOpStubs() };
});

vi.mock("@/lib/public-form", () => ({
  guardPublicSubmission: (...args: unknown[]) =>
    mocks.guardPublicSubmission(...args),
}));

vi.mock("@/lib/booking/availability", () => ({
  SLOT_HOLDING_STATUSES: ["pending", "scheduled", "confirmed"],
  isSlotAvailable: (...args: unknown[]) => mocks.isSlotAvailable(...args),
}));

vi.mock("@/lib/business", () => ({
  getBusinessSettings: async () => ({
    name: "Acme Cleaning",
    address: "100 MG Road",
    phone: "+91 98765 43210",
    autoConfirmBookings: true,
    bufferMinutes: 0,
    concurrentBookings: 1,
    minNoticeHours: 12,
  }),
  toEmailBrand: () => ({ name: "Acme Cleaning" }),
  appUrl: (path: string) => `http://localhost:3000${path}`,
}));

vi.mock("@/lib/contacts", () => ({
  findOrCreateCustomer: (...args: unknown[]) =>
    mocks.findOrCreateCustomer(...(args as [])),
  findCustomerByContact: (...args: unknown[]) =>
    mocks.findCustomerByContact(...args),
}));

vi.mock("@/lib/email", () => ({
  sendEmail: (...args: unknown[]) => mocks.sendEmail(...(args as [])),
}));

vi.mock("@/lib/notify", () => ({
  notifyTeam: (...args: unknown[]) => mocks.notifyTeam(...(args as [])),
}));

vi.mock("@/lib/audit", () => ({
  logActivity: (...args: unknown[]) => mocks.logActivity(...(args as [])),
}));

vi.mock("@/db", () => ({
  db: {
    insert: (table: unknown) => ({
      values: (row: Record<string, unknown>) => {
        const exec = async () => {
          if (table === leads) {
            const lead = {
              id: String(row.id ?? "lead-1"),
              publicToken: "tok_lead_1",
              name: String(row.name ?? "Customer"),
              email: (row.email as string | null) ?? null,
              status: "new",
            };
            store.leads.set(lead.id, lead);
            return [lead];
          }
          if (table === appointments) {
            const appt = {
              id: "appt-1",
              leadId: (row.leadId as string | null) ?? null,
              serviceType: String(row.serviceType ?? "Service"),
              startTime: (row.startTime as Date) ?? new Date(),
              status: String(row.status ?? "pending"),
              staffId: null,
            };
            store.appointments.set(appt.id, appt);
            return [appt];
          }
          if (table === files) {
            return [{ id: "file-1" }];
          }
          return [];
        };
        const p = exec();
        return Object.assign(p, { returning: () => p });
      },
    }),
    delete: () => ({
      where: async (where: Condition) => {
        const conds = flattenConditions(where);
        for (const c of conds) {
          if (c.val) store.deletedIds.push(String(c.val));
        }
      },
    }),
    update: (table: unknown) => ({
      set: (values: Record<string, unknown>) => ({
        where: (where: Condition) => {
          const conds = flattenConditions(where);
          const updated: { id: string }[] = [];
          if (table === quotes) {
            const id = conds.find(
              (c) => c.op === "eq" && c.col === quotes.id,
            )?.val;
            const q = id ? store.quotes.get(String(id)) : undefined;
            if (q && q.status === "sent") {
              q.status = String(values.status);
              updated.push({ id: q.id });
            }
          } else if (table === leads) {
            const id = conds.find(
              (c) => c.op === "eq" && c.col === leads.id,
            )?.val;
            const l = id ? store.leads.get(String(id)) : undefined;
            if (l && typeof values.status === "string") {
              l.status = values.status;
              updated.push({ id: l.id });
            }
          } else if (table === appointments) {
            const id = conds.find(
              (c) => c.op === "eq" && c.col === appointments.id,
            )?.val;
            const a = id ? store.appointments.get(String(id)) : undefined;
            if (a && typeof values.status === "string") {
              a.status = values.status;
              updated.push({ id: a.id });
            }
          }
          const p = Promise.resolve(updated);
          return Object.assign(p, { returning: () => p });
        },
      }),
    }),
    select: () => ({
      from: () => ({
        where: async () => [{ overlapping: mocks.overlappingCount }],
      }),
    }),
    batch: async (queries: Promise<unknown>[]) => Promise.all(queries),
    query: {
      services: {
        findFirst: async ({ where }: { where: Condition }) => {
          const conds = flattenConditions(where);
          const id = conds.find(
            (c) => c.op === "eq" && c.col === services.id,
          )?.val;
          return id ? (store.services.get(String(id)) ?? null) : null;
        },
      },
      quotes: {
        findFirst: async ({ where }: { where: Condition }) => {
          const conds = flattenConditions(where);
          const tok = conds.find(
            (c) => c.op === "eq" && c.col === quotes.publicToken,
          )?.val;
          for (const q of store.quotes.values()) {
            if (q.publicToken === tok) return q;
          }
          return null;
        },
      },
      leads: {
        findFirst: async ({ where }: { where: Condition }) => {
          const conds = flattenConditions(where);
          const tok = conds.find(
            (c) => c.op === "eq" && c.col === leads.publicToken,
          )?.val;
          for (const l of store.leads.values()) {
            if (l.publicToken === tok) return l;
          }
          return null;
        },
      },
      appointments: {
        findFirst: async ({ where }: { where: Condition }) => {
          const conds = flattenConditions(where);
          const id = conds.find(
            (c) => c.op === "eq" && c.col === appointments.id,
          )?.val;
          return id ? (store.appointments.get(String(id)) ?? null) : null;
        },
      },
    },
  },
}));

import {
  cancelBookingFromTracker,
  requestBooking,
  requestQuote,
  respondToQuote,
} from "@/actions/public";

const SVC_ID = "00000000-0000-4000-8000-000000000010";
const FOLDER = "leadflow/public-intake/00000000-0000-4000-8000-000000000020";

describe("public actions (requestBooking, requestQuote, respondToQuote, cancelBookingFromTracker)", () => {
  beforeEach(() => {
    store.services.clear();
    store.quotes.clear();
    store.leads.clear();
    store.appointments.clear();
    store.deletedIds.length = 0;
    mocks.guardPublicSubmission.mockResolvedValue(null);
    mocks.isSlotAvailable.mockResolvedValue(true);
    mocks.overlappingCount = 1;
    mocks.sendEmail.mockClear();
    mocks.notifyTeam.mockClear();
    mocks.logActivity.mockClear();
    vi.stubEnv("NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME", "demo");

    store.services.set(SVC_ID, {
      id: SVC_ID,
      name: "Deep Cleaning",
      durationMinutes: 60,
      isActive: true,
      isBookable: true,
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("validates requestBooking, creates confirmed booking, and rolls back on over-capacity race", async () => {
    // Missing phone when preferredContact is whatsapp -> validation error
    const invalidForm = new FormData();
    invalidForm.set("name", "Asha");
    invalidForm.set("email", "asha@example.com");
    invalidForm.set("preferredContact", "whatsapp");
    invalidForm.set("serviceId", SVC_ID);
    invalidForm.set("startTime", "2026-11-10T10:00:00.000Z");
    const invalidRes = await requestBooking({}, invalidForm);
    expect(invalidRes.errors?.phone).toBeDefined();

    // Valid booking request
    const validForm = new FormData();
    validForm.set("name", "Asha Rao");
    validForm.set("email", "asha@example.com");
    validForm.set("phone", "9876543210");
    validForm.set("preferredContact", "whatsapp");
    validForm.set("serviceId", SVC_ID);
    validForm.set("startTime", "2026-11-10T10:00:00.000Z");
    validForm.set("notes", "Gate code 1234");

    const okRes = await requestBooking({}, validForm);
    expect(okRes).toEqual({ ok: true, token: "tok_lead_1" });
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    expect(mocks.notifyTeam).toHaveBeenCalledTimes(1);

    // Concurrent over-capacity race -> rolls back appointment and lead
    mocks.overlappingCount = 2;
    const raceRes = await requestBooking({}, validForm);
    expect(raceRes.errors?.startTime).toBeDefined();
    expect(store.deletedIds).toContain("appt-1");
  });

  it("validates requestQuote and verifies trusted Cloudinary attachments", async () => {
    const form = new FormData();
    form.set("name", "Rahul");
    form.set("email", "rahul@example.com");
    form.set("preferredContact", "email");
    form.set("serviceId", SVC_ID);
    form.set("details", "Need full 3BHK painting and kitchen cleaning.");
    form.set("address", "Indiranagar, Bengaluru");
    form.set("preferredDate", "2026-11-20");
    form.set("budget", "₹15,000");
    form.set("intakeFolder", FOLDER);
    form.set(
      "attachments",
      JSON.stringify([
        {
          url: `https://res.cloudinary.com/demo/image/upload/v1/${FOLDER}/room.jpg`,
          publicId: `${FOLDER}/room`,
          name: "room.jpg",
          mimeType: "image/jpeg",
          sizeBytes: 102400,
        },
      ]),
    );

    const res = await requestQuote({}, form);
    expect(res).toEqual({ ok: true, token: "tok_lead_1" });

    // Untrusted attachment URL is rejected
    form.set(
      "attachments",
      JSON.stringify([
        {
          url: "https://evil.test/room.jpg",
          publicId: `${FOLDER}/room`,
          name: "room.jpg",
          mimeType: "image/jpeg",
          sizeBytes: 102400,
        },
      ]),
    );
    const badUpload = await requestQuote({}, form);
    expect(badUpload.error).toMatch(/didn't upload properly/);
  });

  it("handles respondToQuote (accept/decline) and cancelBookingFromTracker notice window", async () => {
    store.leads.set("lead-q", {
      id: "lead-q",
      publicToken: "tok_lead_q",
      name: "Asha",
      email: "asha@example.com",
      status: "quote_sent",
    });
    store.quotes.set("q-1", {
      id: "q-1",
      quoteNumber: "Q-2026-0001",
      publicToken: "tok_q_1",
      status: "sent",
      validUntil: "2099-12-31",
      leadId: "lead-q",
      customer: { userId: "u-cust", name: "Asha" },
    });

    const acceptForm = new FormData();
    acceptForm.set("decision", "accept");
    acceptForm.set("name", "Asha Rao");
    const accepted = await respondToQuote("tok_q_1", {}, acceptForm);
    expect(accepted).toEqual({ ok: true });
    expect(store.quotes.get("q-1")?.status).toBe("accepted");
    expect(store.leads.get("lead-q")?.status).toBe("won");

    // Cancel booking from tracker: too close to start time (< 12h) is rejected
    store.appointments.set("appt-soon", {
      id: "appt-soon",
      leadId: "lead-q",
      serviceType: "Deep Cleaning",
      startTime: new Date(Date.now() + 2 * 3_600_000),
      status: "confirmed",
      staffId: null,
    });
    const tooClose = await cancelBookingFromTracker(
      "tok_lead_q",
      "appt-soon",
      {},
      new FormData(),
    );
    expect(tooClose.error).toMatch(/too close to the time/);

    // Future booking (> 12h) cancels cleanly
    store.appointments.set("appt-far", {
      id: "appt-far",
      leadId: "lead-q",
      serviceType: "Deep Cleaning",
      startTime: new Date(Date.now() + 48 * 3_600_000),
      status: "confirmed",
      staffId: null,
    });
    const cancelled = await cancelBookingFromTracker(
      "tok_lead_q",
      "appt-far",
      {},
      new FormData(),
    );
    expect(cancelled).toEqual({ ok: true });
    expect(store.appointments.get("appt-far")?.status).toBe("cancelled");
  });
});
