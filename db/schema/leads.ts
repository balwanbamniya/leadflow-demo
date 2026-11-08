import {
  index,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { publicToken } from "./_tokens";
import { user } from "./auth";
import { services } from "./business";
import { customers } from "./customers";

export const leadStatus = pgEnum("lead_status", [
  "new",
  "contacted",
  "quote_sent",
  "won",
  "lost",
]);
export const leadSource = pgEnum("lead_source", [
  "website",
  "referral",
  "direct",
  "other",
  "whatsapp",
  "email",
  "phone",
]);

/** What the visitor asked for on the public site. */
export const leadIntent = pgEnum("lead_intent", [
  "enquiry",
  "quote",
  "booking",
]);
export const contactChannel = pgEnum("contact_channel", [
  "email",
  "whatsapp",
  "phone",
]);

export const leads = pgTable(
  "leads",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    email: text("email"),
    phone: text("phone"),
    company: text("company"),
    serviceRequested: text("service_requested"),
    message: text("message"),
    status: leadStatus("status").default("new").notNull(),
    source: leadSource("source").default("other").notNull(),
    assignedTo: text("assigned_to").references(() => user.id, {
      onDelete: "set null",
    }),
    customerId: uuid("customer_id").references(() => customers.id, {
      onDelete: "set null",
    }),
    intent: leadIntent("intent").default("enquiry").notNull(),
    preferredContact: contactChannel("preferred_contact"),
    /** Normalised phone for matching WhatsApp and repeat enquiries. */
    phoneE164: text("phone_e164"),
    serviceId: uuid("service_id").references(() => services.id, {
      onDelete: "set null",
    }),
    /** Expected deal size, for the pipeline-value figure. */
    estimatedValue: numeric("estimated_value", { precision: 12, scale: 2 }),
    lostReason: text("lost_reason"),
    /** First reply or status change by the team — drives speed-to-lead. */
    firstResponseAt: timestamp("first_response_at", { withTimezone: true }),
    utmSource: text("utm_source"),
    utmMedium: text("utm_medium"),
    utmCampaign: text("utm_campaign"),
    referrer: text("referrer"),
    publicToken: publicToken(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("leads_status_created_idx").on(table.status, table.createdAt),
    index("leads_assigned_to_idx").on(table.assignedTo),
    index("leads_customer_id_idx").on(table.customerId),
    index("leads_phone_e164_idx").on(table.phoneE164),
    uniqueIndex("leads_public_token_idx").on(table.publicToken),
  ],
);
