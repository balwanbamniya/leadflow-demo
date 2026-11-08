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
import { quotes } from "./quotes";

export const invoiceStatus = pgEnum("invoice_status", [
  "draft",
  "sent",
  "paid",
  "overdue",
  "cancelled",
]);

export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceNumber: text("invoice_number").notNull(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    quoteId: uuid("quote_id").references(() => quotes.id, {
      onDelete: "set null",
    }),
    subtotal: numeric("subtotal", { precision: 12, scale: 2 })
      .default("0.00")
      .notNull(),
    tax: numeric("tax", { precision: 12, scale: 2 }).default("0.00").notNull(),
    total: numeric("total", { precision: 12, scale: 2 })
      .default("0.00")
      .notNull(),
    status: invoiceStatus("status").default("draft").notNull(),
    dueDate: date("due_date"),
    notes: text("notes"),
    publicToken: publicToken(),
    /** Snapshot of the business currency when the invoice was created. */
    currency: text("currency").default("INR").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    voidReason: text("void_reason"),
    reminderCount: integer("reminder_count").default(0).notNull(),
    lastReminderAt: timestamp("last_reminder_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("invoices_number_idx").on(table.invoiceNumber),
    uniqueIndex("invoices_quote_idx").on(table.quoteId),
    uniqueIndex("invoices_public_token_idx").on(table.publicToken),
    index("invoices_customer_idx").on(table.customerId),
    check(
      "invoices_nonnegative_amounts",
      sql`${table.subtotal} >= 0 AND ${table.tax} >= 0 AND ${table.total} >= 0`,
    ),
  ],
);

export const invoiceItems = pgTable(
  "invoice_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    description: text("description").notNull(),
    quantity: integer("quantity").notNull(),
    unitPrice: numeric("unit_price", { precision: 12, scale: 2 }).notNull(),
    total: numeric("total", { precision: 12, scale: 2 }).notNull(),
  },
  (table) => [
    index("invoice_items_invoice_idx").on(table.invoiceId),
    check(
      "invoice_items_positive_values",
      sql`${table.quantity} > 0 AND ${table.unitPrice} >= 0 AND ${table.total} >= 0`,
    ),
  ],
);
