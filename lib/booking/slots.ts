import { parseBusinessDateTime } from "@/lib/time";

export type Interval = { start: Date; end: Date };

export type StaffLeaveInterval = Interval & { staffId: string };

/**
 * Merges overlapping or contiguous leave intervals per staff member so
 * duplicate/overlapping time-off entries for one person only consume 1 unit of capacity.
 */
export function mergeStaffLeave(rows: StaffLeaveInterval[]): Interval[] {
  const byStaff = new Map<string, Interval[]>();
  for (const row of rows) {
    const list = byStaff.get(row.staffId) ?? [];
    list.push({ start: row.start, end: row.end });
    byStaff.set(row.staffId, list);
  }

  const merged: Interval[] = [];
  for (const intervals of byStaff.values()) {
    intervals.sort((a, b) => a.start.getTime() - b.start.getTime());
    let current = intervals[0];
    for (let i = 1; i < intervals.length; i++) {
      const next = intervals[i];
      if (next.start.getTime() <= current.end.getTime()) {
        if (next.end.getTime() > current.end.getTime()) {
          current = { start: current.start, end: next.end };
        }
      } else {
        merged.push(current);
        current = next;
      }
    }
    if (current) merged.push(current);
  }
  return merged;
}

/** Wall-clock opening ranges for one day ("09:30" or "09:30:00"). */
export type OpeningRange = { opensAt: string; closesAt: string };

export type SlotRules = {
  durationMinutes: number;
  intervalMinutes: number;
  /** Kept free before and after every booking. */
  bufferMinutes: number;
  /** How many bookings may overlap. */
  capacity: number;
  /** Nothing starts before this (now + minimum notice). */
  earliestStart: Date;
  timeZone: string;
};

const MINUTE = 60_000;

function toMinutes(clock: string) {
  const [hours, minutes] = clock.split(":").map(Number);
  return hours * 60 + minutes;
}

function clock(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/**
 * Bookable start times on one business day. Pure, so it's unit-tested and
 * re-run on submit to reject a slot someone else took in the meantime.
 */
export function slotsForDay(
  dayKey: string,
  hours: OpeningRange[],
  busy: Interval[],
  closures: Interval[],
  rules: SlotRules,
): Date[] {
  const durationMs = rules.durationMinutes * MINUTE;
  const bufferMs = rules.bufferMinutes * MINUTE;
  const slots: Date[] = [];

  for (const range of hours) {
    const opens = toMinutes(range.opensAt);
    const closes = toMinutes(range.closesAt);
    for (
      let minute = opens;
      minute + rules.durationMinutes <= closes;
      minute += rules.intervalMinutes
    ) {
      const start = parseBusinessDateTime(
        `${dayKey}T${clock(minute)}`,
        rules.timeZone,
      );
      if (!start || start < rules.earliestStart) continue;
      const end = new Date(start.getTime() + durationMs);

      const closed = closures.some(
        (closure) => closure.start < end && closure.end > start,
      );
      if (closed) continue;

      const overlapping = busy.filter(
        (booking) =>
          booking.start.getTime() < end.getTime() + bufferMs &&
          booking.end.getTime() + bufferMs > start.getTime(),
      ).length;
      if (overlapping < rules.capacity) slots.push(start);
    }
  }
  return slots;
}
