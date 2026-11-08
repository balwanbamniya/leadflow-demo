import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { conversations, messages, type messageTemplates } from "@/db/schema";
import { getBusinessSettings } from "@/lib/business";
import { sendConversationEmail } from "@/lib/channels/email";
import {
  isWithinWhatsAppWindow,
  previewText,
  renderTemplate,
  type TemplateVariables,
  templateVariableNames,
} from "@/lib/channels/parse";
import {
  type SendResult,
  sendWhatsAppTemplate,
  sendWhatsAppText,
} from "@/lib/channels/whatsapp";

type Conversation = typeof conversations.$inferSelect;
type Template = typeof messageTemplates.$inferSelect;

export type DeliverResult =
  | { ok: true; messageId: string }
  | { ok: false; error: string; messageId?: string };

async function sendOnChannel(
  conversation: Conversation,
  body: string,
  template: Template | null,
  variables: TemplateVariables,
): Promise<SendResult & { templateName?: string }> {
  switch (conversation.channel) {
    case "portal":
      // Shown in the customer's portal inbox; nothing leaves the app.
      return { ok: true, externalId: null };
    case "whatsapp": {
      if (conversation.optedOutAt) {
        return {
          ok: false,
          error:
            "This contact replied STOP — they can't be messaged until they send START.",
        };
      }
      if (isWithinWhatsAppWindow(conversation.lastInboundAt)) {
        return sendWhatsAppText(conversation.externalKey, body);
      }
      if (!template?.whatsappTemplateName) {
        return {
          ok: false,
          error:
            "It's been over 24 hours since their last message, so WhatsApp only allows an approved template. Pick one that's linked to a Meta template.",
        };
      }
      const result = await sendWhatsAppTemplate(conversation.externalKey, {
        name: template.whatsappTemplateName,
        language: template.whatsappLanguage,
        parameters: templateVariableNames(template.body).map(
          (key) => variables[key as keyof TemplateVariables] ?? "",
        ),
      });
      return { ...result, templateName: template.whatsappTemplateName };
    }
    case "email": {
      const settings = await getBusinessSettings();
      const lastInbound = await db.query.messages.findFirst({
        where: and(
          eq(messages.conversationId, conversation.id),
          eq(messages.direction, "inbound"),
        ),
        orderBy: desc(messages.createdAt),
        columns: { externalId: true },
      });
      const subject = conversation.subject
        ? /^re:/i.test(conversation.subject)
          ? conversation.subject
          : `Re: ${conversation.subject}`
        : `A message from ${settings.name}`;
      return sendConversationEmail({
        to: conversation.externalKey,
        subject,
        body,
        replyToken: conversation.replyToken,
        inReplyTo: lastInbound?.externalId?.startsWith("<")
          ? lastInbound.externalId
          : null,
      });
    }
  }
}

/**
 * Sends a reply on the conversation's channel and records it — failed sends
 * are kept too (status "failed" with the reason) so the thread shows what
 * didn't go out.
 */
export async function deliverMessage(
  conversation: Conversation,
  {
    body,
    template = null,
    variables = {},
    senderId,
  }: {
    body: string;
    template?: Template | null;
    variables?: TemplateVariables;
    senderId: string | null;
  },
): Promise<DeliverResult> {
  const text = renderTemplate(body, variables).trim();
  if (!text) return { ok: false, error: "Write a message first." };

  const result = await sendOnChannel(conversation, text, template, variables);
  const [message] = await db
    .insert(messages)
    .values({
      conversationId: conversation.id,
      customerId: conversation.customerId,
      senderId,
      direction: "outbound",
      channel: conversation.channel,
      body: text,
      externalId: result.ok ? result.externalId : null,
      status: result.ok ? "sent" : "failed",
      error: result.ok ? null : result.error,
      templateName: result.templateName ?? null,
    })
    .returning({ id: messages.id });

  await db
    .update(conversations)
    .set({
      lastMessageAt: new Date(),
      lastMessagePreview: previewText(text),
      // A person replying has read the thread; the automatic greeting hasn't.
      ...(senderId ? { unreadCount: 0 } : {}),
    })
    .where(eq(conversations.id, conversation.id));

  return result.ok
    ? { ok: true, messageId: message.id }
    : { ok: false, error: result.error, messageId: message.id };
}

/** The thread for a contact on a channel, created on first use (e.g. "Message on WhatsApp"). */
export async function getOrCreateConversation(values: {
  channel: Conversation["channel"];
  externalKey: string;
  contactName: string | null;
  customerId?: string | null;
  leadId?: string | null;
  assignedTo?: string | null;
}) {
  const key = and(
    eq(conversations.channel, values.channel),
    eq(conversations.externalKey, values.externalKey),
  );
  const existing = await db.query.conversations.findFirst({ where: key });
  if (existing) return existing;
  await db.insert(conversations).values(values).onConflictDoNothing();
  const created = await db.query.conversations.findFirst({ where: key });
  if (!created) throw new Error("Conversation could not be created");
  return created;
}
