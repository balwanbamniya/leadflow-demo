import { sql } from "drizzle-orm";
import {
  check,
  index,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { invoices } from "./invoices";

export const paymentStatus = pgEnum("payment_status", [
  "created",
  "captured",
  "failed",
  "refunded",
  "cancelled",
]);

export const paymentMethod = pgEnum("payment_method", [
  "razorpay",
  "upi",
  "bank_transfer",
  "card",
  "cash",
  "cheque",
  "other",
]);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "restrict" }),
    razorpayOrderId: text("razorpay_order_id"),
    razorpayPaymentId: text("razorpay_payment_id"),
    signatureVerifiedAt: timestamp("signature_verified_at", {
      withTimezone: true,
    }),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    currency: text("currency").default("INR").notNull(),
    status: paymentStatus("status").default("created").notNull(),
    method: paymentMethod("method").default("razorpay").notNull(),
    /** UTR, cheque number or similar for offline payments. */
    reference: text("reference"),
    /** When the money arrived — capture time online, the stated date offline. */
    paidAt: timestamp("paid_at", { withTimezone: true }),
    recordedBy: text("recorded_by").references(() => user.id, {
      onDelete: "set null",
    }),
    notes: text("notes"),
    /** Set once the receipt email goes out, so retries never send twice. */
    receiptSentAt: timestamp("receipt_sent_at", { withTimezone: true }),
    razorpayResponse:
      jsonb("razorpay_response").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("payments_invoice_idx").on(table.invoiceId),
    uniqueIndex("payments_payment_id_idx").on(table.razorpayPaymentId),
    uniqueIndex("payments_one_open_order")
      .on(table.invoiceId)
      .where(
        sql`${table.status} = 'created' and ${table.razorpayOrderId} is not null`,
      ),
    check("payments_positive_amount", sql`${table.amount} > 0`),
  ],
);
