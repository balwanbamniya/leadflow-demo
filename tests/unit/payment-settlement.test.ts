import { beforeEach, describe, expect, it, vi } from "vitest";
import { invoices, payments } from "@/db/schema";
import {
  capturedTotal,
  isInvoiceCovered,
  reopenedInvoiceStatus,
} from "@/lib/payments";
import { todayKey } from "@/lib/time";
import {
  type Condition,
  createPaymentStore,
  flattenConditions,
  type InvoiceState,
} from "../helpers/fake-db";

const store = createPaymentStore();

const mocks = {
  logActivity: vi.fn<(...args: unknown[]) => Promise<void>>(
    async () => undefined,
  ),
  notifyTeam: vi.fn<(...args: unknown[]) => Promise<void>>(
    async () => undefined,
  ),
  sendPaymentReceipt: vi.fn<(...args: unknown[]) => Promise<void>>(
    async () => undefined,
  ),
};

vi.mock("@/lib/audit", () => ({
  logActivity: (...args: unknown[]) => mocks.logActivity(...args),
  systemActor: { userId: null, type: "system" },
}));

vi.mock("@/lib/notify", () => ({
  notifyTeam: (...args: unknown[]) => mocks.notifyTeam(...args),
}));

vi.mock("@/lib/receipts", () => ({
  sendPaymentReceipt: (...args: unknown[]) => mocks.sendPaymentReceipt(...args),
}));

vi.mock("next/cache", () => ({
  updateTag: vi.fn(),
}));

vi.mock("@/lib/dal", () => ({
  requireOwner: async () => ({ id: "owner-1", role: "owner" }),
}));

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  const { drizzleOpStubs } = await import("../helpers/fake-db");
  return {
    ...actual,
    ...drizzleOpStubs(),
  };
});

let batchQueue = Promise.resolve();

vi.mock("@/db", () => ({
  db: {
    execute: () => Promise.resolve([]),
    insert: (table: unknown) => ({
      select: (query: { values?: unknown[] }) => ({
        returning: () => {
          const run = () => {
            if (table !== payments) return [];
            const vals = query.values ?? [];
            const amountStr = String(vals[1] ?? "0.00");
            const method = (vals[3] ?? "upi") as
              | "upi"
              | "bank_transfer"
              | "cash"
              | "other";
            const invId = String(vals[10] ?? "");
            const inv = store.invoices.get(invId);
            if (!inv || (inv.status !== "sent" && inv.status !== "overdue")) {
              return [];
            }
            const existingCaptured = capturedTotal(
              [...store.payments.values()].filter((p) => p.invoiceId === invId),
            );
            const nextTotal =
              Math.round((existingCaptured + Number(amountStr)) * 100) / 100;
            if (nextTotal > Math.round(Number(inv.total) * 100) / 100) {
              return [];
            }
            const id = `pay-offline-${store.payments.size + 1}`;
            store.payments.set(id, {
              id,
              invoiceId: invId,
              amount: Number(amountStr).toFixed(2),
              currency: "INR",
              status: "captured",
              method,
              razorpayOrderId: null,
              razorpayPaymentId: null,
              paidAt: new Date(),
              signatureVerifiedAt: null,
            });
            return [{ id }];
          };
          return { __deferredRun: run };
        },
      }),
    }),
    batch: async (ops: unknown[]) => {
      const next = batchQueue.then(async () => {
        const results: unknown[] = [];
        for (const op of ops) {
          const deferred = (op as { __deferredRun?: () => unknown })
            ?.__deferredRun;
          results.push(deferred ? deferred() : await (op as Promise<unknown>));
        }
        return results;
      });
      batchQueue = next.then(
        () => undefined,
        () => undefined,
      );
      return next;
    },
    update: (table: unknown) => ({
      set: (values: Record<string, unknown>) => ({
        where: (condition: Condition) => {
          const conds = flattenConditions(condition);
          const updatedRows: unknown[] = [];

          if (table === payments) {
            for (const row of store.payments.values()) {
              const matches = conds.every((c) => {
                if (c.op === "eq" && c.col === payments.razorpayOrderId) {
                  return row.razorpayOrderId === c.val;
                }
                if (c.op === "eq" && c.col === payments.invoiceId) {
                  return row.invoiceId === c.val;
                }
                if (c.op === "eq" && c.col === payments.id) {
                  return row.id === c.val;
                }
                if (c.op === "inArray" && c.col === payments.status) {
                  return (c.vals ?? []).includes(row.status);
                }
                if (c.op === "eq" && c.col === payments.status) {
                  return row.status === c.val;
                }
                return true;
              });
              if (matches) {
                Object.assign(row, values);
                updatedRows.push({ ...row });
              }
            }
          } else if (table === invoices) {
            for (const inv of store.invoices.values()) {
              const invoicePayments = [...store.payments.values()].filter(
                (p) => p.invoiceId === inv.id,
              );
              const covered = isInvoiceCovered(invoicePayments, inv.total);
              const matches = conds.every((c) => {
                if (c.op === "eq" && c.col === invoices.id) {
                  return inv.id === c.val;
                }
                if (c.op === "eq" && c.col === invoices.status) {
                  return inv.status === c.val;
                }
                if (c.op === "inArray" && c.col === invoices.status) {
                  return (c.vals ?? []).includes(inv.status);
                }
                if (c.op === "sql") {
                  return c.text?.trim().startsWith("not ") ? !covered : covered;
                }
                return true;
              });
              if (matches) {
                const nextStatus =
                  typeof values.status === "string"
                    ? (values.status as InvoiceState["status"])
                    : reopenedInvoiceStatus(inv.dueDate, todayKey());
                inv.status = nextStatus;
                inv.paidAt = (values.paidAt as Date | null) ?? null;
                updatedRows.push({ id: inv.id });
              }
            }
          }

          const promise = Promise.resolve(updatedRows);
          return Object.assign(promise, {
            returning: () => Promise.resolve(updatedRows),
          });
        },
      }),
    }),
    query: {
      invoices: {
        findFirst: async ({ where }: { where: Condition }) => {
          const conds = flattenConditions(where);
          const idCond = conds.find(
            (c) => c.op === "eq" && c.col === invoices.id,
          );
          if (!idCond) return null;
          const inv = store.invoices.get(String(idCond.val));
          if (!inv) return null;
          return {
            ...inv,
            currency: "INR",
            payments: [...store.payments.values()].filter(
              (p) => p.invoiceId === inv.id,
            ),
          };
        },
      },
      payments: {
        findFirst: async ({ where }: { where: Condition }) => {
          const conds = flattenConditions(where);
          for (const row of store.payments.values()) {
            const matches = conds.every((c) => {
              if (c.op === "eq" && c.col === payments.razorpayPaymentId) {
                return row.razorpayPaymentId === c.val;
              }
              if (c.op === "eq" && c.col === payments.status) {
                return row.status === c.val;
              }
              return true;
            });
            if (matches) return { ...row };
          }
          return null;
        },
      },
    },
  },
}));

describe("payment settlement & webhook idempotency", () => {
  beforeEach(() => {
    store.invoices.clear();
    store.payments.clear();
    mocks.logActivity.mockClear();
    mocks.notifyTeam.mockClear();
    mocks.sendPaymentReceipt.mockClear();
  });

  it("settles an invoice only when partial offline + online payments cover the total", async () => {
    const { markInvoicePaidIfSettled, settleRazorpayPayment } = await import(
      "@/lib/payment-settlement"
    );

    store.invoices.set("inv-1", {
      id: "inv-1",
      invoiceNumber: "INV-0001",
      total: "1000.00",
      status: "sent",
      dueDate: "2099-12-31",
      paidAt: null,
      customer: { name: "Asha Rao" },
    });

    // 1. Offline partial payment of ₹400.00
    store.payments.set("pay-offline", {
      id: "pay-offline",
      invoiceId: "inv-1",
      amount: "400.00",
      currency: "INR",
      status: "captured",
      method: "upi",
      razorpayOrderId: null,
      razorpayPaymentId: null,
      paidAt: new Date(),
      signatureVerifiedAt: null,
    });

    expect(capturedTotal([...store.payments.values()])).toBe(400);
    await expect(markInvoicePaidIfSettled("inv-1")).resolves.toBe(false);
    expect(store.invoices.get("inv-1")?.status).toBe("sent");

    // 2. Online Razorpay order for the remaining ₹600.00
    store.payments.set("pay-online", {
      id: "pay-online",
      invoiceId: "inv-1",
      amount: "600.00",
      currency: "INR",
      status: "created",
      method: "razorpay",
      razorpayOrderId: "order_600",
      razorpayPaymentId: null,
      paidAt: null,
      signatureVerifiedAt: null,
    });

    const settled = await settleRazorpayPayment({
      orderId: "order_600",
      payment: { id: "pay_rzp_600", amount: 60000, currency: "INR" },
      actor: { userId: "cust-1", type: "customer" },
      signatureVerified: true,
    });

    expect(settled).toEqual({
      settled: true,
      invoiceId: "inv-1",
      overpaidBy: null,
    });
    expect(store.invoices.get("inv-1")?.status).toBe("paid");
    expect(store.invoices.get("inv-1")?.paidAt).toBeInstanceOf(Date);
    expect(mocks.sendPaymentReceipt).toHaveBeenCalledTimes(1);
    expect(mocks.logActivity).toHaveBeenCalledWith(
      { userId: "cust-1", type: "customer" },
      "invoice",
      "inv-1",
      "paid_online",
      expect.objectContaining({
        razorpayPaymentId: "pay_rzp_600",
        amount: "600.00",
        invoicePaid: true,
      }),
    );
  });

  it("handles duplicate verify + webhook deliveries idempotently and never downgrades captured rows", async () => {
    const { markRazorpayAttemptFailed, settleRazorpayPayment } = await import(
      "@/lib/payment-settlement"
    );

    store.invoices.set("inv-2", {
      id: "inv-2",
      invoiceNumber: "INV-0002",
      total: "500.00",
      status: "sent",
      dueDate: "2099-12-31",
      paidAt: null,
      customer: { name: "Rahul" },
    });

    store.payments.set("pay-2", {
      id: "pay-2",
      invoiceId: "inv-2",
      amount: "500.00",
      currency: "INR",
      status: "created",
      method: "razorpay",
      razorpayOrderId: "order_idem_1",
      razorpayPaymentId: null,
      paidAt: null,
      signatureVerifiedAt: null,
    });

    // A first failed attempt marks the order failed, but a retry on the same order still settles
    await markRazorpayAttemptFailed("order_idem_1");
    expect(store.payments.get("pay-2")?.status).toBe("failed");

    // Browser /api/razorpay/verify arrives first
    const first = await settleRazorpayPayment({
      orderId: "order_idem_1",
      payment: { id: "pay_rzp_1", amount: 50000, currency: "INR" },
      actor: { userId: null, type: "public" },
      signatureVerified: true,
    });
    expect(first).toEqual({
      settled: true,
      invoiceId: "inv-2",
      overpaidBy: null,
    });
    expect(store.payments.get("pay-2")?.signatureVerifiedAt).toBeInstanceOf(
      Date,
    );

    // Webhook payment.captured / order.paid arrives second for the same orderId
    const second = await settleRazorpayPayment({
      orderId: "order_idem_1",
      payment: { id: "pay_rzp_1", amount: 50000, currency: "INR" },
      actor: { userId: null, type: "system" },
      signatureVerified: false,
    });
    expect(second).toEqual({ settled: false });

    // Late payment.failed webhook must never overwrite a captured payment
    await markRazorpayAttemptFailed("order_idem_1");
    expect(store.payments.get("pay-2")?.status).toBe("captured");

    // Side effects ran once, not twice
    expect(mocks.sendPaymentReceipt).toHaveBeenCalledTimes(1);
    expect(mocks.notifyTeam).toHaveBeenCalledTimes(1);
    expect(mocks.logActivity).toHaveBeenCalledTimes(1);
  });

  it("reopens a paid invoice on full refund to sent (future due date) or overdue (past due date)", async () => {
    const { recordRazorpayRefund } = await import("@/lib/payment-settlement");

    store.invoices.set("inv-future", {
      id: "inv-future",
      invoiceNumber: "INV-0003",
      total: "750.00",
      status: "paid",
      dueDate: "2099-12-31",
      paidAt: new Date(),
      customer: { name: "Asha" },
    });
    store.payments.set("pay-future", {
      id: "pay-future",
      invoiceId: "inv-future",
      amount: "750.00",
      currency: "INR",
      status: "captured",
      method: "razorpay",
      razorpayOrderId: "order_future",
      razorpayPaymentId: "pay_future_1",
      paidAt: new Date(),
      signatureVerifiedAt: new Date(),
    });

    // Partial refund (< ₹750.00 in paise) is ignored
    await recordRazorpayRefund({
      razorpayPaymentId: "pay_future_1",
      refundedPaise: 25000,
    });
    expect(store.payments.get("pay-future")?.status).toBe("captured");
    expect(store.invoices.get("inv-future")?.status).toBe("paid");

    // Full refund marks payment refunded and reopens invoice to "sent"
    await recordRazorpayRefund({
      razorpayPaymentId: "pay_future_1",
      refundedPaise: 75000,
    });
    expect(store.payments.get("pay-future")?.status).toBe("refunded");
    expect(store.invoices.get("inv-future")?.status).toBe("sent");
    expect(store.invoices.get("inv-future")?.paidAt).toBeNull();

    // Past-due invoice reopens to "overdue" when refunded
    store.invoices.set("inv-past", {
      id: "inv-past",
      invoiceNumber: "INV-0004",
      total: "500.00",
      status: "paid",
      dueDate: "2020-01-01",
      paidAt: new Date(),
      customer: { name: "Vikram" },
    });
    store.payments.set("pay-past", {
      id: "pay-past",
      invoiceId: "inv-past",
      amount: "500.00",
      currency: "INR",
      status: "captured",
      method: "razorpay",
      razorpayOrderId: "order_past",
      razorpayPaymentId: "pay_past_1",
      paidAt: new Date(),
      signatureVerifiedAt: new Date(),
    });

    await recordRazorpayRefund({
      razorpayPaymentId: "pay_past_1",
      refundedPaise: 50000,
    });
    expect(store.payments.get("pay-past")?.status).toBe("refunded");
    expect(store.invoices.get("inv-past")?.status).toBe("overdue");
    expect(store.invoices.get("inv-past")?.paidAt).toBeNull();
  });

  it("records a stale-order overpayment, cancels other open orders, logs overpaid activity, and alerts the team", async () => {
    const { cancelOpenOrders, settleRazorpayPayment } = await import(
      "@/lib/payment-settlement"
    );

    store.invoices.set("inv-over", {
      id: "inv-over",
      invoiceNumber: "INV-0005",
      total: "1000.00",
      status: "sent",
      dueDate: "2099-12-31",
      paidAt: null,
      customer: { name: "Kiran Patel" },
    });

    // Customer opened a ₹1,000.00 Razorpay checkout order before paying ₹400.00 offline
    store.payments.set("pay-stale-order", {
      id: "pay-stale-order",
      invoiceId: "inv-over",
      amount: "1000.00",
      currency: "INR",
      status: "created",
      method: "razorpay",
      razorpayOrderId: "order_stale_1000",
      razorpayPaymentId: null,
      paidAt: null,
      signatureVerifiedAt: null,
    });

    // Offline partial payment of ₹400.00 is recorded and cancels open orders
    store.payments.set("pay-partial-400", {
      id: "pay-partial-400",
      invoiceId: "inv-over",
      amount: "400.00",
      currency: "INR",
      status: "captured",
      method: "upi",
      razorpayOrderId: null,
      razorpayPaymentId: null,
      paidAt: new Date(),
      signatureVerifiedAt: null,
    });
    await cancelOpenOrders("inv-over");
    expect(store.payments.get("pay-stale-order")?.status).toBe("cancelled");

    // Customer completes the already-open ₹1,000.00 checkout modal anyway
    const settled = await settleRazorpayPayment({
      orderId: "order_stale_1000",
      payment: { id: "pay_rzp_1000", amount: 100000, currency: "INR" },
      actor: { userId: null, type: "public" },
      signatureVerified: true,
    });

    expect(settled).toEqual({
      settled: true,
      invoiceId: "inv-over",
      overpaidBy: "400.00",
    });
    expect(store.payments.get("pay-stale-order")?.status).toBe("captured");
    expect(store.invoices.get("inv-over")?.status).toBe("paid");
    expect(mocks.logActivity).toHaveBeenCalledWith(
      { userId: null, type: "public" },
      "invoice",
      "inv-over",
      "overpaid",
      expect.objectContaining({
        razorpayPaymentId: "pay_rzp_1000",
        amount: "1000.00",
        overpaidBy: "400.00",
      }),
    );
    expect(mocks.notifyTeam).toHaveBeenCalledWith(
      expect.objectContaining({
        heading: expect.stringContaining("Overpayment of"),
        lines: expect.arrayContaining([
          "Refund the excess from the invoice page.",
        ]),
      }),
    );
  });

  it("serializes concurrent markPaid calls so only one full-balance payment succeeds without compensating deletes", async () => {
    const { markPaid } = await import("@/actions/invoices");

    const invId = "00000000-0000-4000-8000-000000000055";
    store.invoices.set(invId, {
      id: invId,
      invoiceNumber: "INV-0055",
      total: "800.00",
      status: "sent",
      dueDate: "2099-12-31",
      paidAt: null,
      customer: { name: "Meera Nair" },
    });

    // Open Razorpay order on this invoice should also be cancelled once paid
    store.payments.set("pay-open-800", {
      id: "pay-open-800",
      invoiceId: invId,
      amount: "800.00",
      currency: "INR",
      status: "created",
      method: "razorpay",
      razorpayOrderId: "order_open_800",
      razorpayPaymentId: null,
      paidAt: null,
      signatureVerifiedAt: null,
    });

    const makeForm = (ref: string) => {
      const fd = new FormData();
      fd.set("invoiceId", invId);
      fd.set("amount", "800");
      fd.set("method", "upi");
      fd.set("reference", ref);
      fd.set("paidOn", todayKey());
      fd.set("note", "");
      return fd;
    };

    const [first, second] = await Promise.all([
      markPaid({}, makeForm("UTR-1")),
      markPaid({}, makeForm("UTR-2")),
    ]);

    expect(first).toEqual({ ok: true, invoicePaid: true });
    expect(second.errors?.amount?.[0]).toMatch(
      /exceed the remaining invoice balance/,
    );
    expect(store.payments.get("pay-open-800")?.status).toBe("cancelled");

    const captured = [...store.payments.values()].filter(
      (p) => p.invoiceId === invId && p.status === "captured",
    );
    expect(captured).toHaveLength(1);
    expect(captured[0]?.amount).toBe("800.00");
    expect(store.invoices.get(invId)?.status).toBe("paid");
  });
});
