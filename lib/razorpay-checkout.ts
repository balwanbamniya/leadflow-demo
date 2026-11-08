import "server-only";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import type { Payments } from "razorpay/dist/types/payments";
import { validatePaymentVerification } from "razorpay/dist/utils/razorpay-utils";
import { z } from "zod";
import { db } from "@/db";
import { type invoices, payments } from "@/db/schema";
import type { Actor } from "@/lib/audit";
import { getBusinessSettings } from "@/lib/business";
import { isUniqueViolation } from "@/lib/db-errors";
import { env } from "@/lib/env";
import {
  cancelOpenOrders,
  settleRazorpayPayment,
} from "@/lib/payment-settlement";
import { capturedTotal } from "@/lib/payments";
import { getRazorpay, isRazorpayConfigured, toPaise } from "@/lib/razorpay";

/**
 * Razorpay Checkout for one invoice, shared by the signed-in customer portal
 * and the tokenised public invoice link. Callers decide who may pay which
 * invoice; everything else (amounts, order reuse, verification) lives here.
 */

/** Razorpay rejects orders below ₹1. */
const MIN_ORDER_PAISE = 100;

type InvoiceWithPayments = typeof invoices.$inferSelect & {
  customer: { name: string; email: string } | null;
  payments: (typeof payments.$inferSelect)[];
};

const notConfigured = () =>
  NextResponse.json(
    { error: "Online payments aren't set up yet — please contact us to pay." },
    { status: 503 },
  );

export async function createInvoiceOrder(invoice: InvoiceWithPayments) {
  if (!isRazorpayConfigured()) return notConfigured();
  if (invoice.status !== "sent" && invoice.status !== "overdue") {
    return NextResponse.json(
      { error: "This invoice cannot be paid" },
      { status: 400 },
    );
  }

  const balancePaise =
    toPaise(invoice.total) - toPaise(capturedTotal(invoice.payments));
  if (balancePaise < MIN_ORDER_PAISE) {
    return NextResponse.json(
      { error: "This invoice has no balance that can be paid online." },
      { status: 400 },
    );
  }

  // Reuse the open order for this amount, so a repeat click or a second tab
  // can't create a second payable order for the same invoice.
  const openPayment = invoice.payments.find(
    (payment) =>
      payment.razorpayOrderId &&
      (payment.status === "created" || payment.status === "failed") &&
      toPaise(payment.amount) === balancePaise,
  );

  const { currency, name: businessName } = await getBusinessSettings();
  let orderId = openPayment?.razorpayOrderId;
  if (!orderId) {
    if (invoice.payments.some((payment) => payment.status === "created")) {
      await cancelOpenOrders(invoice.id);
    }

    try {
      const order = await getRazorpay().orders.create({
        amount: balancePaise,
        currency,
        receipt: invoice.invoiceNumber,
        notes: { invoiceId: invoice.id },
      });
      orderId = order.id;
    } catch (error) {
      console.error("Razorpay order creation failed", error);
      return NextResponse.json(
        { error: "Could not start the payment. Please try again." },
        { status: 502 },
      );
    }

    try {
      await db.insert(payments).values({
        invoiceId: invoice.id,
        razorpayOrderId: orderId,
        amount: (balancePaise / 100).toFixed(2),
        currency,
        status: "created",
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      const winner = await db.query.payments.findFirst({
        where: and(
          eq(payments.invoiceId, invoice.id),
          eq(payments.status, "created"),
        ),
      });
      if (winner?.razorpayOrderId && toPaise(winner.amount) === balancePaise) {
        orderId = winner.razorpayOrderId;
      } else {
        throw error;
      }
    }
  }

  return NextResponse.json({
    orderId,
    amount: balancePaise,
    currency: openPayment?.currency ?? currency,
    keyId: env.RAZORPAY_KEY_ID,
    invoiceNumber: invoice.invoiceNumber,
    businessName,
    customerName: invoice.customer?.name,
    customerEmail: invoice.customer?.email,
  });
}

export const verifyBodySchema = z.object({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

/**
 * Called by Checkout's success handler. The invoice is always taken from our
 * own payment row for the order — never from the request — and `mayPay`
 * confirms the caller is allowed to settle that invoice.
 */
export async function verifyInvoicePayment(
  body: unknown,
  mayPay: (
    invoice: typeof invoices.$inferSelect & {
      customer: { userId: string | null } | null;
    },
  ) => boolean,
  actor: Actor,
) {
  if (!isRazorpayConfigured() || !env.RAZORPAY_KEY_SECRET) {
    return notConfigured();
  }

  const parsed = verifyBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } =
    parsed.data;

  const payment = await db.query.payments.findFirst({
    where: eq(payments.razorpayOrderId, razorpay_order_id),
    with: { invoice: { with: { customer: true } } },
  });
  if (!payment || !mayPay(payment.invoice)) {
    return NextResponse.json({ error: "Payment not found" }, { status: 404 });
  }
  if (payment.status === "captured") {
    // The webhook (or an earlier call) already recorded it.
    return NextResponse.json({ ok: true });
  }
  if (payment.status === "refunded") {
    return NextResponse.json(
      { error: "This payment was refunded" },
      { status: 409 },
    );
  }

  const isValid = validatePaymentVerification(
    { order_id: razorpay_order_id, payment_id: razorpay_payment_id },
    razorpay_signature,
    env.RAZORPAY_KEY_SECRET,
  );
  if (!isValid) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  // The signature proves the ids weren't invented; fetching proves the money moved.
  const razorpay = getRazorpay();
  let remote: Payments.RazorpayPayment;
  try {
    remote = await razorpay.payments.fetch(razorpay_payment_id);
    if (remote.status === "authorized") {
      // Accounts with auto-capture off leave payments authorized until captured.
      remote = await razorpay.payments.capture(
        razorpay_payment_id,
        remote.amount,
        remote.currency,
      );
    }
  } catch (error) {
    console.error("Razorpay payment lookup failed", error);
    return NextResponse.json(
      {
        error:
          "We couldn't confirm your payment yet. If money left your account, it will show here shortly.",
      },
      { status: 502 },
    );
  }

  if (
    remote.order_id !== razorpay_order_id ||
    Number(remote.amount) !== toPaise(payment.amount)
  ) {
    return NextResponse.json(
      { error: "Payment does not match this invoice" },
      { status: 400 },
    );
  }
  if (remote.status !== "captured") {
    return NextResponse.json(
      { error: "The payment was not completed" },
      { status: 402 },
    );
  }

  await settleRazorpayPayment({
    orderId: razorpay_order_id,
    payment: {
      id: remote.id,
      method: remote.method,
      amount: remote.amount,
      currency: remote.currency,
      email: remote.email,
      contact: remote.contact,
    },
    actor,
    signatureVerified: true,
  });

  return NextResponse.json({ ok: true });
}
