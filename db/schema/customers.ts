import {
  boolean,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";

export const customers = pgTable(
  "customers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    managedBy: text("managed_by").references(() => user.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    email: text("email").notNull(),
    phone: text("phone"),
    phoneE164: text("phone_e164"),
    company: text("company"),
    address: text("address"),
    notes: text("notes"),
    /** Customer's own preferences, from the client portal. */
    emailNotifications: boolean("email_notifications").notNull().default(true),
    whatsappOptInAt: timestamp("whatsapp_opt_in_at", { withTimezone: true }),
    /** Archived customers drop out of lists and pickers; their history stays. */
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("customers_user_id_idx").on(table.userId),
    index("customers_managed_by_idx").on(table.managedBy),
    index("customers_email_idx").on(table.email),
    index("customers_phone_e164_idx").on(table.phoneE164),
  ],
);
