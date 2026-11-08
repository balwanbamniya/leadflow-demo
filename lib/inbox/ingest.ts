import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  conversations,
  leads,
  type MessageAttachment,
  messages,
} from "@/db/schema";
import { logActivity } from "@/lib/audit";
import { optKeyword, previewText } from "@/lib/channels/parse";
import { findCustomerByContact } from "@/lib/contacts";
import { notifyTeam } from "@/lib/notify";

type Channel = (typeof conversations.$inferSelect)["channel"];

export type InboundMessage = {
  channel: Channel;
  /** E.164 number, lowercased email, or customer id for the portal. */
  externalKey: string;
  contactName: string | null;
  body: string;
  subject?: string | null;
  externalId?: string | null;
  attachments?: MessageAttachment[];
  /** reply+<token>@ address an email was sent to. */
  replyToken?: string | null;
  /** Portal only: the signed-in customer writing. */
  customerId?: string | null;
  senderId?: string | null;
};

const OPEN_LEAD_STATUSES = ["new", "contacted", "quote_sent"] as const;
const channelLabel: Record<Channel, string> = {
  whatsapp: "WhatsApp",
  email: "email",
  portal: "the client portal",
};

/** An open lead from the same number or address, so a second message doesn't make a second lead. */
async function findOpenLead(channel: Channel, key: string) {
  const match =
    channel === "whatsapp"
      ? eq(leads.phoneE164, key)
      : sql`lower(${leads.email}) = ${key}`;
  return (
    (await db.query.leads.findFirst({
      where: and(match, inArray(leads.status, OPEN_LEAD_STATUSES)),
      orderBy: desc(leads.createdAt),
    })) ?? null
  );
}

/** Customer or open lead for a new contact — or a brand-new lead from the first message. */
async function linkContact(message: InboundMessage) {
  if (message.channel === "portal") {
    return {
      customerId: message.customerId ?? null,
      lead: null,
      created: false,
    };
  }
  const customer = await findCustomerByContact(
    message.channel === "whatsapp"
      ? { phoneE164: message.externalKey }
      : { email: message.externalKey },
  );
  if (customer) {
    return {
      customerId: customer.id,
      assignedTo: customer.managedBy,
      lead: null,
      created: false,
    };
  }
  const existing = await findOpenLead(message.channel, message.externalKey);
  if (existing) return { customerId: null, lead: existing, created: false };

  const [lead] = await db
    .insert(leads)
    .values({
      name: message.contactName || message.externalKey,
      email: message.channel === "email" ? message.externalKey : null,
      phone: message.channel === "whatsapp" ? message.externalKey : null,
      phoneE164: message.channel === "whatsapp" ? message.externalKey : null,
      source: message.channel,
      preferredContact: message.channel,
      intent: "enquiry",
      status: "new",
      message: message.subject
        ? `${message.subject}\n\n${message.body}`
        : message.body,
    })
    .returning();
  await logActivity(
    { userId: null, type: message.channel },
    "lead",
    lead.id,
    "created",
    { source: message.channel },
  );
  return { customerId: null, lead, created: true };
}

/**
 * The single inbound path for every channel: de-duplicates provider retries,
 * threads the message, links or creates the lead, honours STOP/START, and
 * alerts the team when something new needs a reply.
 */
export async function ingestInbound(message: InboundMessage) {
  if (message.externalId) {
    const seen = await db.query.messages.findFirst({
      where: eq(messages.externalId, message.externalId),
      columns: { id: true },
    });
    if (seen) return { duplicate: true as const };
  }

  let conversation =
    (message.replyToken
      ? await db.query.conversations.findFirst({
          where: eq(conversations.replyToken, message.replyToken),
        })
      : undefined) ??
    (await db.query.conversations.findFirst({
      where: and(
        eq(conversations.channel, message.channel),
        eq(conversations.externalKey, message.externalKey),
      ),
    }));

  const isNew = !conversation;
  let leadCreated = false;
  if (!conversation) {
    const link = await linkContact(message);
    leadCreated = link.created;
    await db
      .insert(conversations)
      .values({
        channel: message.channel,
        externalKey: message.externalKey,
        contactName: message.contactName,
        customerId: link.customerId,
        leadId: link.lead?.id ?? null,
        assignedTo:
          link.lead?.assignedTo ??
          ("assignedTo" in link ? link.assignedTo : null) ??
          null,
        subject: message.subject ?? null,
      })
      // Two webhook deliveries can race; the unique key keeps one thread.
      .onConflictDoNothing();
    conversation = await db.query.conversations.findFirst({
      where: and(
        eq(conversations.channel, message.channel),
        eq(conversations.externalKey, message.externalKey),
      ),
    });
    if (!conversation) throw new Error("Conversation could not be created");
  }
  const wasClosed = conversation.status !== "open";

  const [inserted] = await db
    .insert(messages)
    .values({
      conversationId: conversation.id,
      customerId: conversation.customerId,
      senderId: message.senderId ?? null,
      direction: "inbound",
      channel: message.channel,
      body: message.body,
      subject: message.subject ?? null,
      attachments: message.attachments ?? [],
      externalId: message.externalId ?? null,
      status: "received",
    })
    .onConflictDoNothing()
    .returning({ id: messages.id });
  if (!inserted) return { duplicate: true as const };

  const keyword =
    message.channel === "whatsapp" ? optKeyword(message.body) : null;
  await db
    .update(conversations)
    .set({
      unreadCount: sql`${conversations.unreadCount} + 1`,
      lastMessageAt: new Date(),
      lastInboundAt: new Date(),
      lastMessagePreview: previewText(
        message.body || message.attachments?.[0]?.name || "",
      ),
      status: "open",
      contactName: conversation.contactName ?? message.contactName,
      subject: conversation.subject ?? message.subject ?? null,
      ...(keyword === "stop" ? { optedOutAt: new Date() } : {}),
      ...(keyword === "start" ? { optedOutAt: null } : {}),
    })
    .where(eq(conversations.id, conversation.id));

  const name =
    conversation.contactName ?? message.contactName ?? message.externalKey;
  if (isNew || wasClosed) {
    await notifyTeam({
      heading: leadCreated
        ? `New ${channelLabel[message.channel]} enquiry from ${name}`
        : `${name} wrote on ${channelLabel[message.channel]}`,
      lines: [previewText(message.body, 300)],
      path: `/inbox/${conversation.id}`,
      actionLabel: "Reply in the inbox",
      assigneeId: conversation.assignedTo,
    });
  }

  return {
    duplicate: false as const,
    conversationId: conversation.id,
    isNew,
    leadCreated,
  };
}
