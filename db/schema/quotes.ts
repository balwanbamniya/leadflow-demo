import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { publicToken } from "./_tokens";
import { customers } from "./customers";
import { leads } from "./leads";

export const quoteStatus = pgEnum("quote_status", [
  "draft",
  "sent",
  "accepted",
  "rejected",
  "expired",
]);

export const quotes = pgTable(
  "quotes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    quoteNumber: text("quote_number").notNull(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    leadId: uuid("lead_id").references(() => leads.id, {
      onDelete: "set null",
    }),
    subtotal: numeric("subtotal", { precision: 12, scale: 2 })
      .default("0.00")
      .notNull(),
    tax: numeric("tax", { precision: 12, scale: 2 }).default("0.00").notNull(),
    total: numeric("total", { precision: 12, scale: 2 })
      .default("0.00")
      .notNull(),
    status: quoteStatus("status").default("draft").notNull(),
    validUntil: date("valid_until"),
    notes: text("notes"),
    publicToken: publicToken(),
    /** Snapshot of the business currency when the quote was created. */
    currency: text("currency").default("INR").notNull(),
    /** When and by whom the customer accepted or declined from the quote link. */
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    respondedByName: text("responded_by_name"),
    declineReason: text("decline_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("quotes_number_idx").on(table.quoteNumber),
    index("quotes_customer_idx").on(table.customerId),
    index("quotes_lead_idx").on(table.leadId),
    uniqueIndex("quotes_public_token_idx").on(table.publicToken),
    check(
      "quotes_nonnegative_amounts",
      sql`${table.subtotal} >= 0 AND ${table.tax} >= 0 AND ${table.total} >= 0`,
    ),
  ],
);

export const quoteItems = pgTable(
  "quote_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    quoteId: uuid("quote_id")
      .notNull()
      .references(() => quotes.id, { onDelete: "cascade" }),
    description: text("description").notNull(),
    quantity: integer("quantity").notNull(),
    unitPrice: numeric("unit_price", { precision: 12, scale: 2 }).notNull(),
    total: numeric("total", { precision: 12, scale: 2 }).notNull(),
  },
  (table) => [
    index("quote_items_quote_idx").on(table.quoteId),
    check(
      "quote_items_positive_values",
      sql`${table.quantity} > 0 AND ${table.unitPrice} >= 0 AND ${table.total} >= 0`,
    ),
  ],
);
