import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { invoices, quotes, user } from "@/db/schema";

const cronState = {
  autoInvoiceReminders: true,
  upcomingAppointments: [
    {
      id: "apt-1",
      title: "AC Service",
      serviceType: "Maintenance",
      startTime: new Date("2026-11-06T09:00:00Z"),
      customer: {
        name: "Asha Rao",
        email: "asha@example.com",
        emailNotifications: true,
      },
    },
  ] as {
    id: string;
    title: string;
    serviceType: string;
    startTime: Date;
    customer: {
      name: string;
      email: string;
      emailNotifications: boolean;
    } | null;
  }[],
  openInvoices: [
    {
      id: "inv-due",
      status: "sent",
      dueDate: "",
      reminderCount: 0,
      lastReminderAt: null as Date | null,
      balance: "500.00",
    },
  ],
  teamMembers: [
    {
      id: "owner-1",
      name: "Priya",
      email: "priya@example.com",
      role: "owner" as "owner" | "staff",
    },
  ],
  updatedUserDigests: new Map<string, string>(),
  sendEmailOk: true,
  sendInvoiceReminderOk: true,
  throwOnWebhooksRetry: false,
};

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  const { drizzleOpStubs } = await import("../helpers/fake-db");
  return { ...actual, ...drizzleOpStubs() };
});

vi.mock("@/lib/business", () => ({
  appUrl: (path: string) => `https://example.com${path}`,
  getBusinessSettings: async () => ({
    name: "Acme Services",
    autoInvoiceReminders: cronState.autoInvoiceReminders,
  }),
  toEmailBrand: () => ({ name: "Acme Services", primaryColor: "#000000" }),
}));

vi.mock("@/lib/email", () => ({
  sendEmail: vi.fn(async () => ({ ok: cronState.sendEmailOk })),
}));

vi.mock("@/lib/receipts", () => ({
  sendInvoiceReminder: vi.fn(async () => ({
    ok: cronState.sendInvoiceReminderOk,
  })),
}));

vi.mock("@/lib/queries/tasks", () => ({
  dueTasksFor: async () => [
    { id: "task-1", title: "Call customer", dueDate: "2026-01-01" },
  ],
}));

vi.mock("@/lib/queries/requests", () => ({
  countPendingRequests: async () => 2,
}));

vi.mock("@/lib/rate-limit", () => ({
  pruneExpiredRateLimits: vi.fn(async () => 4),
}));

vi.mock("@/lib/webhooks/idempotency", () => ({
  retryFailedWebhooks: vi.fn(async () => {
    if (cronState.throwOnWebhooksRetry) {
      throw new Error("Webhook replay database error");
    }
    return { checked: 1, recovered: 1, failed: 0 };
  }),
  pruneWebhookPayloads: vi.fn(async () => 2),
}));

vi.mock("@/db", () => ({
  db: {
    select: () => ({
      from: (table: unknown) => ({
        where: async () => {
          if (table === invoices) return cronState.openInvoices;
          return [];
        },
      }),
    }),
    update: (table: unknown) => ({
      set: (values: Record<string, unknown>) => ({
        where: () => {
          if (table === user && typeof values.digestSentOn === "string") {
            cronState.updatedUserDigests.set("owner-1", values.digestSentOn);
          }
          const rows =
            table === invoices || table === quotes ? [{ id: "row-1" }] : [];
          return Object.assign(Promise.resolve(rows), {
            returning: async () => rows,
          });
        },
      }),
    }),
    query: {
      appointments: {
        findMany: async () => cronState.upcomingAppointments,
      },
      user: {
        findMany: async () => cronState.teamMembers,
      },
    },
  },
}));

import { GET as dailyCronGet, maxDuration } from "@/app/api/cron/daily/route";
import { todayKey } from "@/lib/time";

describe("GET /api/cron/daily", () => {
  beforeEach(() => {
    cronState.autoInvoiceReminders = true;
    cronState.sendEmailOk = true;
    cronState.sendInvoiceReminderOk = true;
    cronState.throwOnWebhooksRetry = false;
    cronState.updatedUserDigests.clear();
    if (cronState.openInvoices[0]) {
      cronState.openInvoices[0].dueDate = todayKey();
    }
    vi.stubEnv("CRON_SECRET", "cron_secret_test_1234567890");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("exports maxDuration = 300 and rejects unauthorized requests with 401", async () => {
    expect(maxDuration).toBe(300);

    const noHeader = await dailyCronGet(
      new Request("https://example.com/api/cron/daily"),
    );
    expect(noHeader.status).toBe(401);

    const wrongHeader = await dailyCronGet(
      new Request("https://example.com/api/cron/daily", {
        headers: { authorization: "Bearer wrong_secret" },
      }),
    );
    expect(wrongHeader.status).toBe(401);
  });

  it("runs all stages with bounded concurrency, updates digestSentOn, and prunes system tables", async () => {
    const res = await dailyCronGet(
      new Request("https://example.com/api/cron/daily", {
        headers: { authorization: "Bearer cron_secret_test_1234567890" },
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      ok: true,
      overdue: { ok: true, value: 1 },
      expiredQuotes: { ok: true, value: 1 },
      reminders: { ok: true, value: { checked: 1, sent: 1 } },
      invoiceReminders: { ok: true, value: { checked: 1, sent: 1 } },
      digests: { ok: true, value: { checked: 1, sent: 1 } },
      webhooksRetried: {
        ok: true,
        value: { checked: 1, recovered: 1, failed: 0 },
      },
      prune: {
        ok: true,
        value: { rateLimitsDeleted: 4, webhookPayloadsScrubbed: 2 },
      },
    });
    expect(cronState.updatedUserDigests.get("owner-1")).toBe(todayKey());
  });

  it("isolates stage failures and returns 207 Multi-Status while preserving other stage results", async () => {
    cronState.throwOnWebhooksRetry = true;

    const res = await dailyCronGet(
      new Request("https://example.com/api/cron/daily", {
        headers: { authorization: "Bearer cron_secret_test_1234567890" },
      }),
    );
    expect(res.status).toBe(207);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.webhooksRetried).toEqual({
      ok: false,
      error: "Webhook replay database error",
    });
    // Other stages still succeeded
    expect(body.reminders).toEqual({
      ok: true,
      value: { checked: 1, sent: 1 },
    });
    expect(body.prune).toEqual({
      ok: true,
      value: { rateLimitsDeleted: 4, webhookPayloadsScrubbed: 2 },
    });
  });
});
