import { after, NextResponse } from "next/server";
import { parseWhatsAppWebhook } from "@/lib/channels/parse";
import { verifyMetaSignature } from "@/lib/channels/whatsapp";
import { env } from "@/lib/env";
import { processWhatsAppPayload } from "@/lib/inbox/process";
import { runOnce } from "@/lib/webhooks/idempotency";

/** Meta's one-time subscription handshake: echo hub.challenge if the verify token matches. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const token = env.WHATSAPP_VERIFY_TOKEN;
  if (
    token &&
    params.get("hub.mode") === "subscribe" &&
    params.get("hub.verify_token") === token
  ) {
    return new Response(params.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

/**
 * Inbound WhatsApp messages and delivery receipts. Meta expects a quick 200
 * and retries otherwise, so the work runs in after(); `runOnce` tracks each
 * message id and failed rows are replayed by `retryFailedWebhooks()`.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  if (
    !verifyMetaSignature(rawBody, request.headers.get("x-hub-signature-256"))
  ) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const { messages } = parseWhatsAppWebhook(payload);
  const eventIds = messages.map((message) => message.externalId);

  after(async () => {
    try {
      if (eventIds.length === 0) {
        await processWhatsAppPayload(payload);
        return;
      }
      for (const eventId of eventIds) {
        await runOnce(
          "whatsapp",
          eventId,
          "message",
          payload as Record<string, unknown>,
          async () => {
            await processWhatsAppPayload(payload);
          },
        );
      }
    } catch (error) {
      console.error("WhatsApp webhook processing failed", error);
    }
  });

  return NextResponse.json({ ok: true });
}
