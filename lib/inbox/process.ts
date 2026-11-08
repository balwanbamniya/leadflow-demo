import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { messages } from "@/db/schema";
import {
  fetchReceivedAttachments,
  fetchReceivedEmail,
  type ResendInboundEvent,
} from "@/lib/channels/email";
import {
  extractReplyToken,
  isStatusUpgrade,
  parseEmailAddress,
  parseWhatsAppWebhook,
} from "@/lib/channels/parse";
import { fetchWhatsAppMedia } from "@/lib/channels/whatsapp";
import { ingestInbound } from "./ingest";

/** Everything in one Meta webhook delivery: new messages and delivery receipts. */
export async function processWhatsAppPayload(payload: unknown) {
  const { messages: inbound, statuses } = parseWhatsAppWebhook(payload);

  for (const status of statuses) {
    const message = await db.query.messages.findFirst({
      where: and(
        eq(messages.externalId, status.externalId),
        eq(messages.direction, "outbound"),
      ),
      columns: { id: true, status: true },
    });
    if (!message || !isStatusUpgrade(message.status, status.status)) continue;
    await db
      .update(messages)
      .set({ status: status.status, error: status.error ?? null })
      .where(eq(messages.id, message.id));
  }

  const results = [];
  for (const message of inbound) {
    const attachment = message.media
      ? await fetchWhatsAppMedia(message.media)
      : null;
    results.push(
      await ingestInbound({
        channel: "whatsapp",
        externalKey: message.from,
        contactName: message.name,
        body: message.text,
        externalId: message.externalId,
        attachments: attachment ? [attachment] : [],
      }),
    );
  }
  return { messages: inbound.length, statuses: statuses.length, results };
}

/** One received email (Resend Inbound): fetch the body, thread it, ingest it. */
export async function processInboundEmail(event: ResendInboundEvent) {
  const { email: from, name } = parseEmailAddress(event.data.from);
  const content = await fetchReceivedEmail(event.data.email_id);
  const attachments = content.attachmentCount
    ? await fetchReceivedAttachments(event.data.email_id)
    : [];
  return ingestInbound({
    channel: "email",
    externalKey: from,
    contactName: name,
    subject: event.data.subject || null,
    body: content.body,
    externalId: content.messageId || `resend:${event.data.email_id}`,
    attachments,
    replyToken: extractReplyToken([...event.data.to, ...(event.data.cc ?? [])]),
  });
}
