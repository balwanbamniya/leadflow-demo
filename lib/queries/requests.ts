import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { appointments } from "@/db/schema";
import { type Actor, appointmentScope, scoped } from "@/lib/permissions";

/** Online bookings waiting for someone to confirm — shown as a banner on both dashboards. */
export async function countPendingRequests(actor: Actor) {
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(appointments)
    .where(scoped(eq(appointments.status, "pending"), appointmentScope(actor)));
  return count;
}
