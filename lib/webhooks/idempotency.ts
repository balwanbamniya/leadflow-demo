import "server-only";
import { and, eq, inArray, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { webhookEvents } from "@/db/schema";
import type { ResendInboundEvent } from "@/lib/channels/email";
import {
  processInboundEmail,
  processWhatsAppPayload,
} from "@/lib/inbox/process";

const MAX_WEBHOOK_ATTEMPTS = 5;

/**
 * Atomically claims and processes an inbound webhook event.
 *
 * - First delivery inserts the row with `claimedAt = now(), attempts = 1`.
 * - Concurrent duplicate delivery while `claimedAt` is fresh (< 5 min) or after
 *   `processedAt` is set gets 0 rows from `onConflictDoUpdate` and returns `"duplicate"`.
 * - Retries of a failed delivery (`claimedAt IS NULL`) or a timed-out worker
 *   (`claimedAt < now() - interval '5 minutes'`) reclaim the row and bump `attempts`.
 */
export async function runOnce(
  provider: string,
  eventId: string,
  eventType: string,
  payload: Record<string, unknown> | null,
  handler: () => Promise<void>,
): Promise<"processed" | "duplicate"> {
  const [claim] = await db
    .insert(webhookEvents)
    .values({
      provider,
      eventId,
      eventType,
      payload,
      claimedAt: new Date(),
      attempts: 1,
    })
    .onConflictDoUpdate({
      target: [webhookEvents.provider, webhookEvents.eventId],
      set: {
        claimedAt: new Date(),
        attempts: sql`${webhookEvents.attempts} + 1`,
      },
      setWhere: sql`${webhookEvents.processedAt} is null
        and (${webhookEvents.claimedAt} is null or ${webhookEvents.claimedAt} < now() - interval '5 minutes')`,
    })
    .returning({ id: webhookEvents.id });

  if (!claim) return "duplicate";

  try {
    await handler();
    await db
      .update(webhookEvents)
      .set({ processedAt: new Date(), claimedAt: null, error: null })
      .where(eq(webhookEvents.id, claim.id));
    return "processed";
  } catch (error) {
    await db
      .update(webhookEvents)
      .set({
        claimedAt: null,
        error: error instanceof Error ? error.message : String(error),
      })
      .where(eq(webhookEvents.id, claim.id));
    throw error;
  }
}

/**
 * Replays failed WhatsApp and Resend Inbound webhook events (`processedAt IS NULL`
 * and `attempts < 5`) from their stored payloads so transient failures inside
 * `after()` never lose a customer message.
 */
export async function retryFailedWebhooks() {
  const pending = await db.query.webhookEvents.findMany({
    where: and(
      inArray(webhookEvents.provider, ["whatsapp", "resend-inbound"]),
      isNull(webhookEvents.processedAt),
      isNotNull(webhookEvents.payload),
      lt(webhookEvents.attempts, MAX_WEBHOOK_ATTEMPTS),
    ),
  });

  let recovered = 0;
  let failed = 0;
  for (const row of pending) {
    if (!row.payload) continue;
    try {
      const outcome = await runOnce(
        row.provider,
        row.eventId,
        row.eventType,
        row.payload,
        async () => {
          if (row.provider === "whatsapp") {
            await processWhatsAppPayload(row.payload);
          } else if (row.provider === "resend-inbound") {
            await processInboundEmail(
              row.payload as unknown as ResendInboundEvent,
            );
          }
        },
      );
      if (outcome === "processed") recovered += 1;
    } catch (error) {
      console.error(
        `Webhook retry failed for ${row.provider}:${row.eventId}`,
        error,
      );
      failed += 1;
    }
  }

  return { checked: pending.length, recovered, failed };
}

/** Nulls out stored webhook `payload`s 30 days after `processedAt` while keeping the dedupe key. */
export async function pruneWebhookPayloads() {
  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const scrubbed = await db
    .update(webhookEvents)
    .set({ payload: null })
    .where(
      and(
        isNotNull(webhookEvents.processedAt),
        isNotNull(webhookEvents.payload),
        lt(webhookEvents.processedAt, cutoff),
      ),
    )
    .returning({ id: webhookEvents.id });
  return scrubbed.length;
}
