import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/** One row per number series (e.g. `INV-2026`), bumped atomically by `lib/numbering.ts`. */
export const documentCounters = pgTable("document_counters", {
  key: text("key").primaryKey(),
  value: integer("value").notNull(),
});

/** Inbound webhook deliveries, kept for de-duplication (providers retry) and debugging. */
export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    provider: text("provider").notNull(),
    eventId: text("event_id").notNull(),
    eventType: text("event_type").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown> | null>(),
    receivedAt: timestamp("received_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    attempts: integer("attempts").default(0).notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    error: text("error"),
  },
  (table) => [
    uniqueIndex("webhook_events_provider_event_idx").on(
      table.provider,
      table.eventId,
    ),
  ],
);

/** Fixed-window counters for `lib/rate-limit.ts` (sign-in, sign-up, password reset, public forms). */
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").primaryKey(),
    count: integer("count").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  },
  (table) => [index("rate_limits_window_start_idx").on(table.windowStart)],
);
