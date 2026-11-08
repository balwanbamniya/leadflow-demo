import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { customers } from "./customers";
import { leads } from "./leads";

export const conversationChannel = pgEnum("conversation_channel", [
  "whatsapp",
  "email",
  "portal",
]);

export const conversationStatus = pgEnum("conversation_status", [
  "open",
  "snoozed",
  "closed",
]);

export const messageDirection = pgEnum("message_direction", [
  "inbound",
  "outbound",
]);

/** Delivery state; inbound messages are `received`. WhatsApp reports sent → delivered → read. */
export const messageStatus = pgEnum("message_status", [
  "received",
  "queued",
  "sent",
  "delivered",
  "read",
  "failed",
]);

export type MessageAttachment = {
  url: string;
  name: string;
  contentType: string;
  size?: number;
};

/**
 * One thread with one contact on one channel: a WhatsApp number, an email
 * address, or a customer's portal inbox. Linked to the customer or lead it
 * belongs to, so the CRM shows every channel together.
 */
export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    channel: conversationChannel("channel").notNull(),
    /** E.164 number (WhatsApp), lowercased address (email) or customer id (portal). */
    externalKey: text("external_key").notNull(),
    contactName: text("contact_name"),
    customerId: uuid("customer_id").references(() => customers.id, {
      onDelete: "set null",
    }),
    leadId: uuid("lead_id").references(() => leads.id, {
      onDelete: "set null",
    }),
    assignedTo: text("assigned_to").references(() => user.id, {
      onDelete: "set null",
    }),
    status: conversationStatus("status").notNull().default("open"),
    unreadCount: integer("unread_count").notNull().default(0),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    /** WhatsApp allows free-form replies for 24 hours after this. */
    lastInboundAt: timestamp("last_inbound_at", { withTimezone: true }),
    lastMessagePreview: text("last_message_preview"),
    /** Email subject of the thread, reused as "Re: …" on replies. */
    subject: text("subject"),
    /** Goes in the reply-to address (reply+token@…) so email replies find their thread. */
    replyToken: text("reply_token")
      .notNull()
      .default(sql`replace(gen_random_uuid()::text, '-', '')`),
    /** Set when the contact sends STOP on WhatsApp; outbound is blocked until START. */
    optedOutAt: timestamp("opted_out_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("conversations_channel_key_idx").on(
      table.channel,
      table.externalKey,
    ),
    uniqueIndex("conversations_reply_token_idx").on(table.replyToken),
    index("conversations_last_message_idx").on(table.lastMessageAt),
    index("conversations_assigned_idx").on(table.assignedTo),
    index("conversations_customer_idx").on(table.customerId),
    index("conversations_lead_idx").on(table.leadId),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conversationId: uuid("conversation_id").references(() => conversations.id, {
      onDelete: "cascade",
    }),
    /** Denormalised from the conversation so a customer's history spans channels. */
    customerId: uuid("customer_id").references(() => customers.id, {
      onDelete: "cascade",
    }),
    /** The team member or portal customer who wrote it; null for WhatsApp/email contacts. */
    senderId: text("sender_id").references(() => user.id, {
      onDelete: "set null",
    }),
    direction: messageDirection("direction").notNull().default("outbound"),
    channel: conversationChannel("channel").notNull().default("portal"),
    body: text("body").notNull(),
    subject: text("subject"),
    attachments: jsonb("attachments")
      .$type<MessageAttachment[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    /** WhatsApp message id or email Message-ID; unique so provider retries never duplicate. */
    externalId: text("external_id"),
    status: messageStatus("status").notNull().default("sent"),
    error: text("error"),
    /** Approved WhatsApp template used outside the 24-hour window. */
    templateName: text("template_name"),
    isRead: boolean("is_read").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("messages_customer_created_idx").on(
      table.customerId,
      table.createdAt,
    ),
    index("messages_conversation_created_idx").on(
      table.conversationId,
      table.createdAt,
    ),
    index("messages_sender_idx").on(table.senderId),
    uniqueIndex("messages_external_id_idx").on(table.externalId),
  ],
);

/**
 * Canned replies with {{name}}, {{booking_link}}, {{quote_link}} and
 * {{pay_link}} placeholders. `whatsappTemplateName` maps one to a template
 * approved in Meta, which is what may be sent outside the 24-hour window.
 */
export const messageTemplates = pgTable(
  "message_templates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    /** Stable handle the app looks templates up by, e.g. "quote_link". */
    key: text("key"),
    name: text("name").notNull(),
    body: text("body").notNull(),
    whatsappTemplateName: text("whatsapp_template_name"),
    whatsappLanguage: text("whatsapp_language").notNull().default("en"),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [uniqueIndex("message_templates_key_idx").on(table.key)],
);
