import "server-only";
import { and, eq, gt, inArray, lt, ne } from "drizzle-orm";
import { db } from "@/db";
import { appointments, customers } from "@/db/schema";
import { formatTime } from "@/lib/format";

const LIVE = ["pending", "scheduled", "confirmed"] as const;

/**
 * Other live bookings the same person already has in this window. Returns a
 * warning sentence (or null) — double-booking is allowed, just never silent.
 */
export async function staffConflictWarning({
  staffId,
  start,
  end,
  excludeId,
}: {
  staffId: string | null;
  start: Date;
  end: Date;
  excludeId?: string;
}) {
  if (!staffId) return null;
  const clashes = await db
    .select({
      startTime: appointments.startTime,
      endTime: appointments.endTime,
      customerName: customers.name,
    })
    .from(appointments)
    .leftJoin(customers, eq(appointments.customerId, customers.id))
    .where(
      and(
        eq(appointments.staffId, staffId),
        inArray(appointments.status, LIVE),
        lt(appointments.startTime, end),
        gt(appointments.endTime, start),
        excludeId ? ne(appointments.id, excludeId) : undefined,
      ),
    )
    .limit(3);
  if (clashes.length === 0) return null;
  const first = clashes[0];
  const more = clashes.length > 1 ? ` (and ${clashes.length - 1} more)` : "";
  return `Heads up: this overlaps ${first.customerName ?? "another booking"} at ${formatTime(first.startTime)}–${formatTime(first.endTime)}${more} for the same person.`;
}
