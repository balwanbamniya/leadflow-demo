import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  numeric,
  pgTable,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";

/**
 * The one business this deployment serves (single-tenant, white-labelled).
 * Always row id 1; `lib/business.ts` falls back to these defaults until the
 * owner saves the settings page.
 */
export const businessSettings = pgTable(
  "business_settings",
  {
    id: integer("id").primaryKey().default(1),
    name: text("name").notNull().default("LeadFlow"),
    legalName: text("legal_name"),
    logoUrl: text("logo_url"),
    email: text("email"),
    phone: text("phone"),
    whatsappNumber: text("whatsapp_number"),
    website: text("website"),
    address: text("address"),
    taxId: text("tax_id"),
    currency: text("currency").notNull().default("INR"),
    taxLabel: text("tax_label").notNull().default("GST"),
    defaultTaxRate: numeric("default_tax_rate", { precision: 5, scale: 2 })
      .notNull()
      .default("0"),
    invoicePrefix: text("invoice_prefix").notNull().default("INV"),
    quotePrefix: text("quote_prefix").notNull().default("Q"),
    paymentTermsDays: integer("payment_terms_days").notNull().default(14),
    quoteValidityDays: integer("quote_validity_days").notNull().default(30),
    documentFooter: text("document_footer"),
    /** Daily emails before, on and after an invoice's due date. */
    autoInvoiceReminders: boolean("auto_invoice_reminders")
      .notNull()
      .default(true),
    /** Google review link sent after completed jobs. */
    googleReviewUrl: text("google_review_url"),
    /** Ask for a review automatically when a job is marked completed. */
    autoReviewRequests: boolean("auto_review_requests")
      .notNull()
      .default(false),
    /** Sent on WhatsApp to a first-time contact; null turns it off. */
    whatsappAutoReply: text("whatsapp_auto_reply"),
    autoConfirmBookings: boolean("auto_confirm_bookings")
      .notNull()
      .default(false),
    minNoticeHours: integer("min_notice_hours").notNull().default(12),
    maxAdvanceDays: integer("max_advance_days").notNull().default(60),
    slotIntervalMinutes: integer("slot_interval_minutes").notNull().default(30),
    bufferMinutes: integer("buffer_minutes").notNull().default(0),
    concurrentBookings: integer("concurrent_bookings").notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [check("business_settings_singleton", sql`${table.id} = 1`)],
);

export const services = pgTable(
  "services",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description"),
    durationMinutes: integer("duration_minutes").notNull().default(60),
    /** "From" price shown publicly; null means "price on request". */
    priceFrom: numeric("price_from", { precision: 12, scale: 2 }),
    isBookable: boolean("is_bookable").notNull().default(true),
    isPublic: boolean("is_public").notNull().default(true),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("services_slug_idx").on(table.slug),
    index("services_active_sort_idx").on(table.isActive, table.sortOrder),
    check("services_positive_duration", sql`${table.durationMinutes} > 0`),
    check(
      "services_nonnegative_price",
      sql`${table.priceFrom} is null or ${table.priceFrom} >= 0`,
    ),
  ],
);

/** Opening hours as wall-clock ranges in the business timezone; several per weekday allow a lunch break. */
export const businessHours = pgTable(
  "business_hours",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    /** 0 = Sunday … 6 = Saturday, matching Date#getDay(). */
    weekday: smallint("weekday").notNull(),
    opensAt: time("opens_at").notNull(),
    closesAt: time("closes_at").notNull(),
  },
  (table) => [
    index("business_hours_weekday_idx").on(table.weekday),
    check(
      "business_hours_weekday_range",
      sql`${table.weekday} between 0 and 6`,
    ),
    check("business_hours_order", sql`${table.closesAt} > ${table.opensAt}`),
  ],
);

/** Closures: the whole business when `staffId` is null, otherwise one team member's leave. */
export const timeOff = pgTable(
  "time_off",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    staffId: text("staff_id").references(() => user.id, {
      onDelete: "cascade",
    }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("time_off_range_idx").on(table.startsAt, table.endsAt),
    check("time_off_order", sql`${table.endsAt} > ${table.startsAt}`),
  ],
);
