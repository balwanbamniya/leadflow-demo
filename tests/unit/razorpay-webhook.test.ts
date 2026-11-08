import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { webhookEvents } from "@/db/schema";
import {
  type Condition,
  createPaymentStore,
  flattenConditions,
} from "../helpers/fake-db";

const store = createPaymentStore();
const afterCallbacks: (() => Promise<void>)[] = [];

const handlers = {
  settleRazorpayPayment: vi.fn(async () => ({ settled: true })),
  markRazorpayAttemptFailed: vi.fn(async () => undefined),
  recordRazorpayRefund: vi.fn(async () => undefined),
  verifyResendWebhook: vi.fn(),
  processInboundEmail: vi.fn(async () => ({ duplicate: false })),
  processWhatsAppPayload: vi.fn(async () => ({
    messages: 1,
    statuses: 0,
    results: [],
  })),
};

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    after: (cb: () => Promise<void>) => {
      afterCallbacks.push(cb);
    },
  };
});

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  const { drizzleOpStubs } = await import("../helpers/fake-db");
  return { ...actual, ...drizzleOpStubs() };
});

vi.mock("@/lib/payment-settlement", () => ({
  settleRazorpayPayment: (...args: unknown[]) =>
    handlers.settleRazorpayPayment(...(args as [])),
  markRazorpayAttemptFailed: (...args: unknown[]) =>
    handlers.markRazorpayAttemptFailed(...(args as [])),
  recordRazorpayRefund: (...args: unknown[]) =>
    handlers.recordRazorpayRefund(...(args as [])),
}));

vi.mock("@/lib/channels/email", () => ({
  verifyResendWebhook: (...args: unknown[]) =>
    handlers.verifyResendWebhook(...args),
}));

vi.mock("@/lib/inbox/process", () => ({
  processInboundEmail: (...args: unknown[]) =>
    handlers.processInboundEmail(...(args as [])),
  processWhatsAppPayload: (...args: unknown[]) =>
    handlers.processWhatsAppPayload(...(args as [])),
}));

const FIVE_MINUTES_MS = 5 * 60 * 1000;

vi.mock("@/db", () => ({
  db: {
    insert: (table: unknown) => ({
      values: (row: {
        provider: string;
        eventId: string;
        eventType: string;
        payload: Record<string, unknown> | null;
        claimedAt?: Date;
        attempts?: number;
      }) => ({
        onConflictDoUpdate: () => ({
          returning: async () => {
            if (table !== webhookEvents) return [];
            const key = `${row.provider}:${row.eventId}`;
            const existing = store.webhookEvents.get(key);
            if (!existing) {
              const created = {
                id: key,
                provider: row.provider,
                eventId: row.eventId,
                eventType: row.eventType,
                payload: row.payload,
                claimedAt: row.claimedAt ?? new Date(),
                attempts: row.attempts ?? 1,
                processedAt: null,
                error: null,
              };
              store.webhookEvents.set(key, created);
              return [{ id: created.id }];
            }
            const staleClaim =
              existing.claimedAt === null ||
              existing.claimedAt.getTime() < Date.now() - FIVE_MINUTES_MS;
            if (existing.processedAt !== null || !staleClaim) {
              return [];
            }
            existing.claimedAt = new Date();
            existing.attempts += 1;
            return [{ id: existing.id }];
          },
        }),
      }),
    }),
    update: (table: unknown) => ({
      set: (values: {
        processedAt?: Date | null;
        claimedAt?: Date | null;
        error?: string | null;
        payload?: Record<string, unknown> | null;
      }) => ({
        where: (where: Condition) => {
          const updated: { id: string }[] = [];
          if (table === webhookEvents) {
            const conds = flattenConditions(where);
            const idCond = conds.find(
              (c) => c.op === "eq" && c.col === webhookEvents.id,
            );
            if (idCond) {
              const existing = store.webhookEvents.get(String(idCond.val));
              if (existing) {
                Object.assign(existing, values);
                updated.push({ id: existing.id });
              }
            } else {
              const ltCond = conds.find(
                (c) => c.op === "lt" && c.col === webhookEvents.processedAt,
              );
              const cutoff =
                ltCond?.val instanceof Date ? ltCond.val : new Date(0);
              for (const row of store.webhookEvents.values()) {
                if (
                  row.processedAt !== null &&
                  row.payload !== null &&
                  row.processedAt < cutoff
                ) {
                  Object.assign(row, values);
                  updated.push({ id: row.id });
                }
              }
            }
          }
          const promise = Promise.resolve(updated);
          return Object.assign(promise, {
            returning: () => Promise.resolve(updated),
          });
        },
      }),
    }),
    query: {
      webhookEvents: {
        findMany: async ({ where }: { where: Condition }) => {
          const conds = flattenConditions(where);
          const providerCond = conds.find(
            (c) => c.op === "inArray" && c.col === webhookEvents.provider,
          );
          const ltCond = conds.find(
            (c) => c.op === "lt" && c.col === webhookEvents.attempts,
          );
          const maxAttempts = Number(ltCond?.val ?? 5);
          const allowedProviders = (providerCond?.vals ?? []) as string[];
          return [...store.webhookEvents.values()].filter(
            (row) =>
              allowedProviders.includes(row.provider) &&
              row.processedAt === null &&
              row.payload !== null &&
              row.attempts < maxAttempts,
          );
        },
      },
    },
  },
}));

import { POST as razorpayWebhookPost } from "@/app/api/razorpay/webhook/route";
import { POST as emailWebhookPost } from "@/app/api/webhooks/email/route";
import {
  GET as whatsappWebhookGet,
  POST as whatsappWebhookPost,
} from "@/app/api/webhooks/whatsapp/route";
import {
  pruneWebhookPayloads,
  retryFailedWebhooks,
  runOnce,
} from "@/lib/webhooks/idempotency";

const RZP_SECRET = "rzp_whsec_test";
const WA_SECRET = "wa_app_secret_test";

function signRzp(raw: string) {
  return createHmac("sha256", RZP_SECRET).update(raw).digest("hex");
}

function signWa(raw: string) {
  return `sha256=${createHmac("sha256", WA_SECRET).update(raw).digest("hex")}`;
}

describe("Webhook routes (/api/razorpay/webhook, /api/webhooks/email, /api/webhooks/whatsapp)", () => {
  beforeEach(() => {
    store.webhookEvents.clear();
    afterCallbacks.length = 0;
    for (const fn of Object.values(handlers)) fn.mockClear();
    vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", RZP_SECRET);
    vi.stubEnv("WHATSAPP_APP_SECRET", WA_SECRET);
    vi.stubEnv("WHATSAPP_VERIFY_TOKEN", "wa_verify_token_123");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("Razorpay webhook rejects invalid signatures and malformed JSON", async () => {
    const badSig = await razorpayWebhookPost(
      new Request("http://localhost/api/razorpay/webhook", {
        method: "POST",
        headers: { "x-razorpay-signature": "invalid" },
        body: "{}",
      }),
    );
    expect(badSig.status).toBe(400);

    const badJson = "{not-json";
    const badPayload = await razorpayWebhookPost(
      new Request("http://localhost/api/razorpay/webhook", {
        method: "POST",
        headers: { "x-razorpay-signature": signRzp(badJson) },
        body: badJson,
      }),
    );
    expect(badPayload.status).toBe(400);
  });

  it("Razorpay webhook settles once, deduplicates retries, and returns 500 on handler error", async () => {
    const payload = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_123",
            order_id: "order_123",
            amount: 50000,
            currency: "INR",
          },
        },
      },
    });
    const makeReq = (eventId = "evt_rzp_1") =>
      new Request("http://localhost/api/razorpay/webhook", {
        method: "POST",
        headers: {
          "x-razorpay-signature": signRzp(payload),
          "x-razorpay-event-id": eventId,
        },
        body: payload,
      });

    // First delivery fails inside handler -> 500 and error recorded
    handlers.settleRazorpayPayment.mockRejectedValueOnce(
      new Error("DB timeout"),
    );
    const failedRes = await razorpayWebhookPost(makeReq("evt_rzp_1"));
    expect(failedRes.status).toBe(500);
    expect(store.webhookEvents.get("razorpay:evt_rzp_1")?.error).toBe(
      "DB timeout",
    );
    expect(
      store.webhookEvents.get("razorpay:evt_rzp_1")?.processedAt,
    ).toBeNull();

    // Retry of the same event succeeds -> 200 and processedAt recorded
    const retryRes = await razorpayWebhookPost(makeReq("evt_rzp_1"));
    expect(retryRes.status).toBe(200);
    expect(
      store.webhookEvents.get("razorpay:evt_rzp_1")?.processedAt,
    ).toBeInstanceOf(Date);
    expect(store.webhookEvents.get("razorpay:evt_rzp_1")?.error).toBeNull();

    // Duplicate delivery after success -> { ok: true, duplicate: true }
    const dupRes = await razorpayWebhookPost(makeReq("evt_rzp_1"));
    expect(await dupRes.json()).toEqual({ ok: true, duplicate: true });
    expect(handlers.settleRazorpayPayment).toHaveBeenCalledTimes(2);

    // payment.failed and refund.processed events
    const failedEvent = JSON.stringify({
      event: "payment.failed",
      payload: { payment: { entity: { order_id: "order_fail" } } },
    });
    await razorpayWebhookPost(
      new Request("http://localhost/api/razorpay/webhook", {
        method: "POST",
        headers: { "x-razorpay-signature": signRzp(failedEvent) },
        body: failedEvent,
      }),
    );
    expect(handlers.markRazorpayAttemptFailed).toHaveBeenCalledWith(
      "order_fail",
    );

    const refundEvent = JSON.stringify({
      event: "refund.processed",
      payload: { refund: { entity: { payment_id: "pay_123", amount: 50000 } } },
    });
    await razorpayWebhookPost(
      new Request("http://localhost/api/razorpay/webhook", {
        method: "POST",
        headers: { "x-razorpay-signature": signRzp(refundEvent) },
        body: refundEvent,
      }),
    );
    expect(handlers.recordRazorpayRefund).toHaveBeenCalledWith({
      razorpayPaymentId: "pay_123",
      refundedPaise: 50000,
    });
  });

  it("Resend inbound email webhook verifies signature, deduplicates, and reports 500 on error", async () => {
    handlers.verifyResendWebhook.mockReturnValueOnce(null);
    const unauthorized = await emailWebhookPost(
      new Request("http://localhost/api/webhooks/email", {
        method: "POST",
        body: "{}",
      }),
    );
    expect(unauthorized.status).toBe(401);

    // Ignored event type
    handlers.verifyResendWebhook.mockReturnValueOnce({
      type: "email.sent",
      data: { email_id: "em_0" },
    });
    const ignored = await emailWebhookPost(
      new Request("http://localhost/api/webhooks/email", {
        method: "POST",
        body: "{}",
      }),
    );
    expect(await ignored.json()).toEqual({ ok: true, ignored: "email.sent" });

    // Valid email.received event
    const event = {
      type: "email.received",
      data: { email_id: "em_123" },
    };
    handlers.verifyResendWebhook.mockReturnValue(event);
    const req = () =>
      new Request("http://localhost/api/webhooks/email", {
        method: "POST",
        headers: { "svix-id": "svix_1" },
        body: JSON.stringify(event),
      });

    const first = await emailWebhookPost(req());
    expect(first.status).toBe(200);
    expect(handlers.processInboundEmail).toHaveBeenCalledTimes(1);

    const duplicate = await emailWebhookPost(req());
    expect(await duplicate.json()).toEqual({ ok: true, duplicate: true });
    expect(handlers.processInboundEmail).toHaveBeenCalledTimes(1);

    // Handler failure -> 500
    handlers.processInboundEmail.mockRejectedValueOnce(
      new Error("Resend API 500"),
    );
    const failRes = await emailWebhookPost(
      new Request("http://localhost/api/webhooks/email", {
        method: "POST",
        headers: { "svix-id": "svix_2" },
        body: JSON.stringify(event),
      }),
    );
    expect(failRes.status).toBe(500);
    expect(store.webhookEvents.get("resend-inbound:svix_2")?.error).toBe(
      "Resend API 500",
    );
  });

  it("WhatsApp webhook handles subscription GET handshake and POST after() processing", async () => {
    const okGet = await whatsappWebhookGet(
      new Request(
        "http://localhost/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wa_verify_token_123&hub.challenge=challenge_xyz",
      ),
    );
    expect(okGet.status).toBe(200);
    expect(await okGet.text()).toBe("challenge_xyz");

    const badGet = await whatsappWebhookGet(
      new Request(
        "http://localhost/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong",
      ),
    );
    expect(badGet.status).toBe(403);

    // POST invalid signature -> 401
    const badPost = await whatsappWebhookPost(
      new Request("http://localhost/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "x-hub-signature-256": "sha256=bad" },
        body: "{}",
      }),
    );
    expect(badPost.status).toBe(401);

    // Valid POST payload
    const waPayload = JSON.stringify({
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [
                  { wa_id: "919876543210", profile: { name: "Ravi" } },
                ],
                messages: [
                  {
                    id: "wamid.1",
                    from: "919876543210",
                    type: "text",
                    text: { body: "Hi" },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const okPost = await whatsappWebhookPost(
      new Request("http://localhost/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "x-hub-signature-256": signWa(waPayload) },
        body: waPayload,
      }),
    );
    expect(okPost.status).toBe(200);
    expect(afterCallbacks).toHaveLength(1);
    await afterCallbacks[0]?.();
    expect(handlers.processWhatsAppPayload).toHaveBeenCalledTimes(1);
    expect(
      store.webhookEvents.get("whatsapp:wamid.1")?.processedAt,
    ).toBeInstanceOf(Date);
  });

  it("recovers failed WhatsApp events via retryFailedWebhooks, suppresses in-flight duplicates, and prunes old payloads", async () => {
    const waPayload = JSON.stringify({
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [
                  { wa_id: "919876543210", profile: { name: "Ravi" } },
                ],
                messages: [
                  {
                    id: "wamid.fail_1",
                    from: "919876543210",
                    type: "text",
                    text: { body: "Need a callback" },
                  },
                ],
              },
            },
          ],
        },
      ],
    });

    // 1. WhatsApp after() throws on first delivery -> row saved with error, processedAt = null
    handlers.processWhatsAppPayload.mockRejectedValueOnce(
      new Error("Temporary DB error"),
    );
    await whatsappWebhookPost(
      new Request("http://localhost/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "x-hub-signature-256": signWa(waPayload) },
        body: waPayload,
      }),
    );
    await afterCallbacks[0]?.();

    const failedRow = store.webhookEvents.get("whatsapp:wamid.fail_1");
    expect(failedRow?.processedAt).toBeNull();
    expect(failedRow?.claimedAt).toBeNull();
    expect(failedRow?.attempts).toBe(1);
    expect(failedRow?.error).toBe("Temporary DB error");

    // 2. retryFailedWebhooks() replays the failed WhatsApp event and marks it processed
    const retrySummary = await retryFailedWebhooks();
    expect(retrySummary).toEqual({ checked: 1, recovered: 1, failed: 0 });
    expect(failedRow?.processedAt).toBeInstanceOf(Date);
    expect(failedRow?.error).toBeNull();
    expect(failedRow?.attempts).toBe(2);

    // 3. In-flight claim (< 5 min old) suppresses concurrent duplicate execution
    store.webhookEvents.set("whatsapp:wamid.inflight", {
      id: "whatsapp:wamid.inflight",
      provider: "whatsapp",
      eventId: "wamid.inflight",
      eventType: "message",
      payload: { test: true },
      claimedAt: new Date(),
      attempts: 1,
      processedAt: null,
      error: null,
    });
    const inFlightHandler = vi.fn(async () => undefined);
    const inFlightOutcome = await runOnce(
      "whatsapp",
      "wamid.inflight",
      "message",
      { test: true },
      inFlightHandler,
    );
    expect(inFlightOutcome).toBe("duplicate");
    expect(inFlightHandler).not.toHaveBeenCalled();

    // 4. Stale claim (> 5 min old) is reclaimed and processed
    const staleRow = store.webhookEvents.get("whatsapp:wamid.inflight");
    if (staleRow) {
      staleRow.claimedAt = new Date(Date.now() - 10 * 60 * 1000);
    }
    const reclaimedOutcome = await runOnce(
      "whatsapp",
      "wamid.inflight",
      "message",
      { test: true },
      inFlightHandler,
    );
    expect(reclaimedOutcome).toBe("processed");
    expect(inFlightHandler).toHaveBeenCalledTimes(1);

    // 5. pruneWebhookPayloads() scrubs payloads older than 30 days
    if (failedRow) {
      failedRow.processedAt = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
    }
    const scrubbedCount = await pruneWebhookPayloads();
    expect(scrubbedCount).toBe(1);
    expect(failedRow?.payload).toBeNull();
    expect(staleRow?.payload).not.toBeNull();
  });
});
