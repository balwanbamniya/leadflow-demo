import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import Razorpay from "razorpay";
import { systemActor } from "@/lib/audit";
import { env } from "@/lib/env";
import {
  markRazorpayAttemptFailed,
  recordRazorpayRefund,
  settleRazorpayPayment,
} from "@/lib/payment-settlement";
import { runOnce } from "@/lib/webhooks/idempotency";

type PaymentEntity = {
  id?: string;
  order_id?: string;
  method?: string;
  amount?: number;
  currency?: string;
  email?: string;
  contact?: string;
};

type RazorpayEvent = {
  event: string;
  payload?: {
    payment?: { entity?: PaymentEntity };
    refund?: { entity?: { payment_id?: string; amount?: number } };
  };
};

async function handleEvent(body: RazorpayEvent) {
  const payment = body.payload?.payment?.entity;

  switch (body.event) {
    // order.paid carries the payment entity too, so either one settles it.
    case "payment.captured":
    case "order.paid":
      if (payment?.id && payment.order_id) {
        await settleRazorpayPayment({
          orderId: payment.order_id,
          payment: {
            id: payment.id,
            method: payment.method,
            amount: payment.amount,
            currency: payment.currency,
            email: payment.email,
            contact: payment.contact,
          },
          actor: systemActor,
          signatureVerified: false,
        });
      }
      break;
    case "payment.failed":
      if (payment?.order_id) await markRazorpayAttemptFailed(payment.order_id);
      break;
    case "refund.processed": {
      const refund = body.payload?.refund?.entity;
      if (refund?.payment_id && refund.amount) {
        await recordRazorpayRefund({
          razorpayPaymentId: refund.payment_id,
          refundedPaise: refund.amount,
        });
      }
      break;
    }
  }
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature") ?? "";
  const secret = env.RAZORPAY_WEBHOOK_SECRET ?? "";

  const isValid =
    secret.length > 0 &&
    Razorpay.validateWebhookSignature(rawBody, signature, secret);
  if (!isValid) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  let body: RazorpayEvent;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  // Razorpay retries deliveries; its event id (or the body hash) de-duplicates them.
  const eventId =
    request.headers.get("x-razorpay-event-id") ??
    createHash("sha256").update(rawBody).digest("hex");

  try {
    const outcome = await runOnce(
      "razorpay",
      eventId,
      body.event,
      body as unknown as Record<string, unknown>,
      () => handleEvent(body),
    );
    if (outcome === "duplicate") {
      return NextResponse.json({ ok: true, duplicate: true });
    }
  } catch (error) {
    console.error("Razorpay webhook processing failed", error);
    // A non-2xx makes Razorpay retry; the handlers are idempotent.
    return NextResponse.json({ error: "Processing failed" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
