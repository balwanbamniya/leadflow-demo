import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { invoices, payments } from "@/db/schema";
import { type Condition, flattenConditions } from "../helpers/fake-db";

const rzpMocks = {
  ordersCreate: vi.fn(),
  paymentsFetch: vi.fn(),
  paymentsCapture: vi.fn(),
  cancelOpenOrders: vi.fn(async () => undefined),
  settleRazorpayPayment: vi.fn(async () => ({
    settled: true,
    invoiceId: "00000000-0000-4000-8000-000000000001",
    overpaidBy: null,
  })),
  authorizeApi: vi.fn(),
};

type CheckoutInvoice = {
  id: string;
  invoiceNumber: string;
  publicToken: string;
  status: "draft" | "sent" | "paid" | "overdue" | "cancelled";
  total: string;
  currency: string;
  customer: {
    id: string;
    userId: string | null;
    name: string;
    email: string;
  } | null;
  payments: {
    id: string;
    invoiceId: string;
    amount: string;
    currency: string;
    status: "created" | "captured" | "failed" | "refunded" | "cancelled";
    razorpayOrderId: string | null;
  }[];
};

const store = {
  invoices: new Map<string, CheckoutInvoice>(),
  insertedPayments: [] as Record<string, unknown>[],
  insertNextError: null as unknown,
};

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  const { drizzleOpStubs } = await import("../helpers/fake-db");
  return { ...actual, ...drizzleOpStubs() };
});

vi.mock("@/lib/business", () => ({
  getBusinessSettings: async () => ({
    currency: "INR",
    name: "Acme Services",
  }),
}));

vi.mock("@/lib/payment-settlement", () => ({
  cancelOpenOrders: (...args: unknown[]) =>
    rzpMocks.cancelOpenOrders(...(args as [])),
  settleRazorpayPayment: (...args: unknown[]) =>
    rzpMocks.settleRazorpayPayment(...(args as [])),
}));

vi.mock("@/lib/dal", () => ({
  authorizeApi: (...args: unknown[]) => rzpMocks.authorizeApi(...args),
}));

vi.mock("@/lib/razorpay", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/razorpay")>();
  return {
    ...actual,
    getRazorpay: () => ({
      orders: {
        create: (...args: unknown[]) => rzpMocks.ordersCreate(...args),
      },
      payments: {
        fetch: (...args: unknown[]) => rzpMocks.paymentsFetch(...args),
        capture: (...args: unknown[]) => rzpMocks.paymentsCapture(...args),
      },
    }),
  };
});

vi.mock("@/db", () => ({
  db: {
    insert: (table: unknown) => ({
      values: (row: Record<string, unknown>) => {
        if (store.insertNextError) {
          const err = store.insertNextError;
          store.insertNextError = null;
          return Promise.reject(err);
        }
        if (table === payments) {
          store.insertedPayments.push(row);
        }
        return Promise.resolve([row]);
      },
    }),
    query: {
      invoices: {
        findFirst: async ({ where }: { where: Condition }) => {
          const conds = flattenConditions(where);
          for (const inv of store.invoices.values()) {
            const matches = conds.every((c) => {
              if (c.op === "eq" && c.col === invoices.id)
                return inv.id === c.val;
              if (c.op === "eq" && c.col === invoices.publicToken) {
                return inv.publicToken === c.val;
              }
              return true;
            });
            if (matches) return inv;
          }
          return null;
        },
      },
      payments: {
        findFirst: async ({ where }: { where: Condition }) => {
          const conds = flattenConditions(where);
          for (const inv of store.invoices.values()) {
            for (const p of inv.payments) {
              const matches = conds.every((c) => {
                if (c.op === "eq" && c.col === payments.razorpayOrderId) {
                  return p.razorpayOrderId === c.val;
                }
                if (c.op === "eq" && c.col === payments.invoiceId) {
                  return p.invoiceId === c.val;
                }
                if (c.op === "eq" && c.col === payments.status) {
                  return p.status === c.val;
                }
                return true;
              });
              if (matches) {
                return { ...p, invoice: inv };
              }
            }
          }
          return null;
        },
      },
    },
  },
}));

import { POST as portalOrderPost } from "@/app/api/razorpay/order/route";
import { POST as portalVerifyPost } from "@/app/api/razorpay/verify/route";
import { POST as publicOrderPost } from "@/app/api/site/invoices/[token]/order/route";
import { POST as publicVerifyPost } from "@/app/api/site/invoices/[token]/verify/route";
import {
  createInvoiceOrder,
  verifyInvoicePayment,
} from "@/lib/razorpay-checkout";

const KEY_ID = "rzp_test_key123";
const KEY_SECRET = "rzp_test_secret456";
const INV_ID = "00000000-0000-4000-8000-000000000001";

function makeInvoice(
  overrides: Partial<CheckoutInvoice> = {},
): CheckoutInvoice {
  return {
    id: INV_ID,
    invoiceNumber: "INV-2026-0001",
    publicToken: "tok_inv_1",
    status: "sent",
    total: "1200.00",
    currency: "INR",
    customer: {
      id: "cust-1",
      userId: "user-cust-1",
      name: "Asha Rao",
      email: "asha@example.com",
    },
    payments: [],
    ...overrides,
  };
}

function signCheckout(orderId: string, paymentId: string, secret = KEY_SECRET) {
  return createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
}

describe("Razorpay checkout (createInvoiceOrder & verifyInvoicePayment)", () => {
  beforeEach(() => {
    store.invoices.clear();
    store.insertedPayments.length = 0;
    store.insertNextError = null;
    rzpMocks.ordersCreate.mockReset();
    rzpMocks.paymentsFetch.mockReset();
    rzpMocks.paymentsCapture.mockReset();
    rzpMocks.cancelOpenOrders.mockClear();
    rzpMocks.settleRazorpayPayment.mockClear();
    rzpMocks.authorizeApi.mockReset();
    vi.stubEnv("RAZORPAY_KEY_ID", KEY_ID);
    vi.stubEnv("RAZORPAY_KEY_SECRET", KEY_SECRET);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns 503 when Razorpay is not configured", async () => {
    vi.stubEnv("RAZORPAY_KEY_ID", "");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "");
    const res = await createInvoiceOrder(makeInvoice() as never);
    expect(res.status).toBe(503);
  });

  it("rejects non-payable statuses and sub-100-paise balances", async () => {
    const draftRes = await createInvoiceOrder(
      makeInvoice({ status: "draft" }) as never,
    );
    expect(draftRes.status).toBe(400);

    const coveredRes = await createInvoiceOrder(
      makeInvoice({
        total: "500.00",
        payments: [
          {
            id: "p1",
            invoiceId: INV_ID,
            amount: "499.50",
            currency: "INR",
            status: "captured",
            razorpayOrderId: null,
          },
        ],
      }) as never,
    );
    expect(coveredRes.status).toBe(400);
  });

  it("reuses an open order matching the balance or creates a new one", async () => {
    const withOpen = makeInvoice({
      payments: [
        {
          id: "p-open",
          invoiceId: INV_ID,
          amount: "1200.00",
          currency: "INR",
          status: "created",
          razorpayOrderId: "order_existing",
        },
      ],
    });
    const reusedRes = await createInvoiceOrder(withOpen as never);
    expect(reusedRes.status).toBe(200);
    expect(await reusedRes.json()).toMatchObject({
      orderId: "order_existing",
      amount: 120000,
      keyId: KEY_ID,
    });
    expect(rzpMocks.ordersCreate).not.toHaveBeenCalled();

    // Fresh order creation
    rzpMocks.ordersCreate.mockResolvedValueOnce({ id: "order_new_123" });
    const createdRes = await createInvoiceOrder(makeInvoice() as never);
    expect(createdRes.status).toBe(200);
    expect(await createdRes.json()).toMatchObject({
      orderId: "order_new_123",
      amount: 120000,
    });
    expect(store.insertedPayments).toHaveLength(1);
    expect(store.insertedPayments[0]).toMatchObject({
      invoiceId: INV_ID,
      razorpayOrderId: "order_new_123",
      amount: "1200.00",
      status: "created",
    });

    // Razorpay SDK failure returns 502
    rzpMocks.ordersCreate.mockRejectedValueOnce(new Error("Razorpay down"));
    const failedRes = await createInvoiceOrder(makeInvoice() as never);
    expect(failedRes.status).toBe(502);

    // Stale open order (₹1,200) when ₹400 is already captured -> cancels stale order & creates ₹800 order
    rzpMocks.ordersCreate.mockResolvedValueOnce({ id: "order_800" });
    const invWithStale = makeInvoice({
      payments: [
        {
          id: "p-stale",
          invoiceId: INV_ID,
          amount: "1200.00",
          currency: "INR",
          status: "created",
          razorpayOrderId: "order_stale_1200",
        },
        {
          id: "p-cap",
          invoiceId: INV_ID,
          amount: "400.00",
          currency: "INR",
          status: "captured",
          razorpayOrderId: null,
        },
      ],
    });
    const staleRes = await createInvoiceOrder(invWithStale as never);
    expect(staleRes.status).toBe(200);
    expect(rzpMocks.cancelOpenOrders).toHaveBeenCalledWith(INV_ID);
    expect(await staleRes.json()).toMatchObject({
      orderId: "order_800",
      amount: 80000,
    });

    // Concurrent order creation race (23505 unique violation) -> reuses winner's order
    const raceInv = makeInvoice({
      payments: [
        {
          id: "p-winner",
          invoiceId: INV_ID,
          amount: "1200.00",
          currency: "INR",
          status: "created",
          razorpayOrderId: "order_winner_1200",
        },
      ],
    });
    store.invoices.set(INV_ID, raceInv);
    store.insertNextError = { code: "23505" };
    rzpMocks.ordersCreate.mockResolvedValueOnce({ id: "order_loser_1200" });
    const raceRes = await createInvoiceOrder(makeInvoice() as never);
    expect(raceRes.status).toBe(200);
    expect(await raceRes.json()).toMatchObject({
      orderId: "order_winner_1200",
      amount: 120000,
    });
  });

  it("enforces mayPay, handles captured/refunded rows, checks signatures, and captures authorized payments", async () => {
    const inv = makeInvoice({
      payments: [
        {
          id: "p-1",
          invoiceId: INV_ID,
          amount: "1200.00",
          currency: "INR",
          status: "created",
          razorpayOrderId: "order_1",
        },
      ],
    });
    store.invoices.set(INV_ID, inv);

    // Invalid body -> 400
    const badBody = await verifyInvoicePayment({}, () => true, {
      userId: null,
      type: "public",
    });
    expect(badBody.status).toBe(400);

    // Unauthorized caller (mayPay = false) -> 404
    const forbidden = await verifyInvoicePayment(
      {
        razorpay_order_id: "order_1",
        razorpay_payment_id: "pay_1",
        razorpay_signature: signCheckout("order_1", "pay_1"),
      },
      () => false,
      { userId: "other-user", type: "customer" },
    );
    expect(forbidden.status).toBe(404);

    // Invalid signature -> 400
    const badSig = await verifyInvoicePayment(
      {
        razorpay_order_id: "order_1",
        razorpay_payment_id: "pay_1",
        razorpay_signature: "wrong_signature",
      },
      () => true,
      { userId: null, type: "public" },
    );
    expect(badSig.status).toBe(400);

    // Remote amount mismatch -> 400
    rzpMocks.paymentsFetch.mockResolvedValueOnce({
      id: "pay_1",
      order_id: "order_1",
      amount: 50000,
      currency: "INR",
      status: "captured",
    });
    const mismatch = await verifyInvoicePayment(
      {
        razorpay_order_id: "order_1",
        razorpay_payment_id: "pay_1",
        razorpay_signature: signCheckout("order_1", "pay_1"),
      },
      () => true,
      { userId: null, type: "public" },
    );
    expect(mismatch.status).toBe(400);

    // Remote status not captured (e.g. failed) -> 402
    rzpMocks.paymentsFetch.mockResolvedValueOnce({
      id: "pay_1",
      order_id: "order_1",
      amount: 120000,
      currency: "INR",
      status: "failed",
    });
    const incomplete = await verifyInvoicePayment(
      {
        razorpay_order_id: "order_1",
        razorpay_payment_id: "pay_1",
        razorpay_signature: signCheckout("order_1", "pay_1"),
      },
      () => true,
      { userId: null, type: "public" },
    );
    expect(incomplete.status).toBe(402);

    // Remote status "authorized" -> calls capture() and settles
    rzpMocks.paymentsFetch.mockResolvedValueOnce({
      id: "pay_1",
      order_id: "order_1",
      amount: 120000,
      currency: "INR",
      status: "authorized",
    });
    rzpMocks.paymentsCapture.mockResolvedValueOnce({
      id: "pay_1",
      order_id: "order_1",
      amount: 120000,
      currency: "INR",
      status: "captured",
      method: "upi",
    });
    const okRes = await verifyInvoicePayment(
      {
        razorpay_order_id: "order_1",
        razorpay_payment_id: "pay_1",
        razorpay_signature: signCheckout("order_1", "pay_1"),
      },
      () => true,
      { userId: "user-cust-1", type: "customer" },
    );
    expect(okRes.status).toBe(200);
    expect(rzpMocks.paymentsCapture).toHaveBeenCalledWith(
      "pay_1",
      120000,
      "INR",
    );
    expect(rzpMocks.settleRazorpayPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: "order_1",
        signatureVerified: true,
      }),
    );

    // Already captured -> 200 no-op
    if (inv.payments[0]) inv.payments[0].status = "captured";
    const dupRes = await verifyInvoicePayment(
      {
        razorpay_order_id: "order_1",
        razorpay_payment_id: "pay_1",
        razorpay_signature: signCheckout("order_1", "pay_1"),
      },
      () => true,
      { userId: null, type: "public" },
    );
    expect(dupRes.status).toBe(200);

    // Refunded -> 409
    if (inv.payments[0]) inv.payments[0].status = "refunded";
    const refundedRes = await verifyInvoicePayment(
      {
        razorpay_order_id: "order_1",
        razorpay_payment_id: "pay_1",
        razorpay_signature: signCheckout("order_1", "pay_1"),
      },
      () => true,
      { userId: null, type: "public" },
    );
    expect(refundedRes.status).toBe(409);
  });

  it("handles portal and public checkout route handlers", async () => {
    const inv = makeInvoice({
      payments: [
        {
          id: "p-route",
          invoiceId: INV_ID,
          amount: "1200.00",
          currency: "INR",
          status: "captured",
          razorpayOrderId: "order_route",
        },
      ],
    });
    store.invoices.set(INV_ID, inv);

    // Public order route: unknown token -> 404
    const notFoundOrder = await publicOrderPost(
      new Request("http://localhost/api/site/invoices/bad/order", {
        method: "POST",
      }),
      { params: Promise.resolve({ token: "bad" }) },
    );
    expect(notFoundOrder.status).toBe(404);

    // Public verify route: matching token -> 200
    const pubVerify = await publicVerifyPost(
      new Request("http://localhost/api/site/invoices/tok_inv_1/verify", {
        method: "POST",
        body: JSON.stringify({
          razorpay_order_id: "order_route",
          razorpay_payment_id: "pay_r",
          razorpay_signature: signCheckout("order_route", "pay_r"),
        }),
      }),
      { params: Promise.resolve({ token: "tok_inv_1" }) },
    );
    expect(pubVerify.status).toBe(200);

    // Portal order route: customer owns invoice -> 400 because already covered
    rzpMocks.authorizeApi.mockResolvedValue({
      user: { id: "user-cust-1", role: "customer" },
    });
    const portalOrder = await portalOrderPost(
      new Request("http://localhost/api/razorpay/order", {
        method: "POST",
        body: JSON.stringify({ invoiceId: INV_ID }),
      }),
    );
    expect(portalOrder.status).toBe(400);

    // Portal verify route: customer owns invoice -> 200
    const portalVerify = await portalVerifyPost(
      new Request("http://localhost/api/razorpay/verify", {
        method: "POST",
        body: JSON.stringify({
          razorpay_order_id: "order_route",
          razorpay_payment_id: "pay_r",
          razorpay_signature: signCheckout("order_route", "pay_r"),
        }),
      }),
    );
    expect(portalVerify.status).toBe(200);
  });
});
