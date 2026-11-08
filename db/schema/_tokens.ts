import { sql } from "drizzle-orm";
import { text } from "drizzle-orm/pg-core";

/**
 * Unguessable link token (256 random bits as hex) for pages customers open
 * without signing in — the request tracker, quote and invoice links. The
 * database fills it, so existing rows get one when the column is added.
 */
export const publicToken = () =>
  text("public_token")
    .notNull()
    .default(
      sql`replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')`,
    );
