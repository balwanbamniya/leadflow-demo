import "server-only";
import { db } from "@/db";
import { activityLogs } from "@/db/schema";

export type EntityType =
  | "lead"
  | "customer"
  | "appointment"
  | "invoice"
  | "quote";

type ActorType = (typeof activityLogs.$inferInsert)["actorType"];

/** A signed-in user (passed as a plain id) or a non-user source such as a webhook or cron job. */
export type Actor = string | { userId: string | null; type: ActorType };

export const systemActor: Actor = { userId: null, type: "system" };

export async function logActivity(
  actor: Actor,
  entityType: EntityType,
  entityId: string,
  action: string,
  metadata?: Record<string, unknown>,
): Promise<void> {
  const { userId, type } =
    typeof actor === "string"
      ? { userId: actor, type: "user" as const }
      : actor;
  await db.insert(activityLogs).values({
    userId,
    actorType: type,
    entityType,
    entityId,
    action,
    metadata,
  });
}
