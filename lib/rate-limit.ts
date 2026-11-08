import "server-only";
import { lt, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { rateLimits } from "@/db/schema";

/**
 * Fixed-window limiter in Postgres — no extra service to run. One upsert
 * either opens a fresh window or bumps the counter, so concurrent requests
 * can't both slip under the limit.
 */
export async function rateLimit(
  key: string,
  { limit, windowSeconds }: { limit: number; windowSeconds: number },
) {
  const window = sql.raw(`interval '${Math.floor(windowSeconds)} seconds'`);
  const [{ count }] = await db
    .insert(rateLimits)
    .values({ key, count: 1, windowStart: sql`now()` })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${rateLimits.windowStart} < now() - ${window} then 1 else ${rateLimits.count} + 1 end`,
        windowStart: sql`case when ${rateLimits.windowStart} < now() - ${window} then now() else ${rateLimits.windowStart} end`,
      },
    })
    .returning({ count: rateLimits.count });
  return count <= limit;
}

/** Best-effort client IP behind Vercel's proxy. */
export async function clientIp() {
  const headerList = await headers();
  return (
    headerList.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headerList.get("x-real-ip") ||
    "unknown"
  );
}

/** True when every key is still under its limit (all counters are bumped). */
export async function withinLimits(
  checks: { key: string; limit: number; windowSeconds: number }[],
) {
  const results = await Promise.all(
    checks.map(({ key, ...options }) => rateLimit(key, options)),
  );
  return results.every(Boolean);
}

/** Deletes rate-limit windows older than 24 hours (the longest window in the app). */
export async function pruneExpiredRateLimits() {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const deleted = await db
    .delete(rateLimits)
    .where(lt(rateLimits.windowStart, cutoff))
    .returning({ key: rateLimits.key });
  return deleted.length;
}
