import { NextResponse } from "next/server";
import { verifyResendWebhook } from "@/lib/channels/email";
import { processInboundEmail } from "@/lib/inbox/process";
import { runOnce } from "@/lib/webhooks/idempotency";

/**
 * Resend Inbound's email.received webhook. The event carries metadata only,
 * so the body is fetched here; a failure answers 500 and Resend retries
 * (the Message-ID de-duplicates).
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const event = verifyResendWebhook(rawBody, request.headers);
  if (!event) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }
  if (event.type !== "email.received") {
    return NextResponse.json({ ok: true, ignored: event.type });
  }

  const eventId = request.headers.get("svix-id") ?? event.data.email_id;
  try {
    const outcome = await runOnce(
      "resend-inbound",
      eventId,
      event.type,
      event as unknown as Record<string, unknown>,
      async () => {
        await processInboundEmail(event);
      },
    );
    if (outcome === "duplicate") {
      return NextResponse.json({ ok: true, duplicate: true });
    }
  } catch (error) {
    console.error("Inbound email processing failed", error);
    return NextResponse.json({ error: "Processing failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
