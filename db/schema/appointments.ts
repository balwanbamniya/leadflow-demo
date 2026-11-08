import { sql } from "drizzle-orm";
import {
  check,
  index,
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
import { leads } from "./leads";

export const appointmentStatus = pgEnum("appointment_status", [
  "scheduled",
  "confirmed",
  "completed",
  "cancelled",
  /** Booked online, waiting for the team to confirm. */
  "pending",
  "no_show",
]);

export const appointments = pgTable(
  "appointments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    staffId: text("staff_id").references(() => user.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    description: text("description"),
    serviceId: uuid("service_id").references(() => services.id, {
      onDelete: "set null",
    }),
    /** Service name as booked — kept even if the catalog entry changes or goes. */
    serviceType: text("service_type").notNull(),
    startTime: timestamp("start_time", { withTimezone: true }).notNull(),
    endTime: timestamp("end_time", { withTimezone: true }).notNull(),
    status: appointmentStatus("status").default("scheduled").notNull(),
    notes: text("notes"),
    /** Set by the daily cron so a reminder goes out once per appointment. */
    reminderSentAt: timestamp("reminder_sent_at", { withTimezone: true }),
    /** Set once a review request goes out, so a customer is asked only once per job. */
    reviewRequestedAt: timestamp("review_requested_at", { withTimezone: true }),
    /** The enquiry this booking came from (online bookings create both). */
    leadId: uuid("lead_id").references(() => leads.id, {
      onDelete: "set null",
    }),
    publicToken: publicToken(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("appointments_customer_start_idx").on(
      table.customerId,
      table.startTime,
    ),
    index("appointments_staff_start_idx").on(table.staffId, table.startTime),
    index("appointments_lead_idx").on(table.leadId),
    uniqueIndex("appointments_public_token_idx").on(table.publicToken),
    check(
      "appointments_time_order",
      sql`${table.endTime} > ${table.startTime}`,
    ),
  ],
);
