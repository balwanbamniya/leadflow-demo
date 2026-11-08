import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { customers } from "./customers";
import { leads } from "./leads";

export const files = pgTable(
  "files",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    /** Customer files, or photos attached to an enquiry before there's a customer. */
    customerId: uuid("customer_id").references(() => customers.id, {
      onDelete: "cascade",
    }),
    leadId: uuid("lead_id").references(() => leads.id, { onDelete: "cascade" }),
    /** Null for files a visitor attached on the public site. */
    uploadedBy: text("uploaded_by").references(() => user.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    url: text("url").notNull(),
    cloudinaryId: text("cloudinary_id"),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("files_customer_idx").on(table.customerId),
    index("files_uploaded_by_idx").on(table.uploadedBy),
    index("files_lead_idx").on(table.leadId),
    check(
      "files_has_owner",
      sql`${table.customerId} is not null or ${table.leadId} is not null`,
    ),
  ],
);
