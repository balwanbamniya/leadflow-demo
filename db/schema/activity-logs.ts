import {
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";

/** Who performed the action — `userId` is null for everything but signed-in users. */
export const actorType = pgEnum("actor_type", [
  "user",
  "customer",
  "system",
  "public",
  "whatsapp",
  "email",
]);

export const activityLogs = pgTable(
  "activity_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    actorType: actorType("actor_type").default("user").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: uuid("entity_id").notNull(),
    action: text("action").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("activity_logs_entity_idx").on(table.entityType, table.entityId),
    index("activity_logs_user_created_idx").on(table.userId, table.createdAt),
  ],
);
