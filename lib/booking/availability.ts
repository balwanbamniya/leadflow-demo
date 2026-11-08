import "server-only";
import { and, eq, gt, inArray, isNull, lt, or } from "drizzle-orm";
import { db } from "@/db";
import { appointments, timeOff, user } from "@/db/schema";
import { getBusinessHours, getBusinessSettings } from "@/lib/business";
import {
  addDaysToKey,
  businessDayKey,
  businessDayRange,
  businessTimeZone,
  todayKey,
} from "@/lib/time";
import {
  type Interval,
  mergeStaffLeave,
  type StaffLeaveInterval,
  slotsForDay,
} from "./slots";

/** Statuses that hold a slot: requests count too, so two visitors can't ask for the same time. */
export const SLOT_HOLDING_STATUSES = [
  "pending",
  "scheduled",
  "confirmed",
] as const;

export type DayAvailability = { day: string; slots: string[] };

async function loadBusyAndClosures(
  rangeStart: Date,
  rangeEnd: Date,
  bufferMinutes: number,
) {
  const bufferMs = bufferMinutes * 60_000;
  const queryStart = new Date(rangeStart.getTime() - bufferMs);
  const queryEnd = new Date(rangeEnd.getTime() + bufferMs);

  const [busyRows, timeOffRows] = await Promise.all([
    db
      .select({ start: appointments.startTime, end: appointments.endTime })
      .from(appointments)
      .where(
        and(
          inArray(appointments.status, SLOT_HOLDING_STATUSES),
          lt(appointments.startTime, queryEnd),
          gt(appointments.endTime, queryStart),
        ),
      ),
    db
      .select({
        start: timeOff.startsAt,
        end: timeOff.endsAt,
        staffId: timeOff.staffId,
      })
      .from(timeOff)
      .leftJoin(user, eq(timeOff.staffId, user.id))
      .where(
        and(
          lt(timeOff.startsAt, queryEnd),
          gt(timeOff.endsAt, queryStart),
          or(isNull(timeOff.staffId), isNull(user.deactivatedAt)),
        ),
      ),
  ]);

  const closureRows = timeOffRows.filter((row) => row.staffId === null);
  const staffLeaveRows = timeOffRows.filter(
    (row): row is StaffLeaveInterval => row.staffId !== null,
  );
  // Whole-business closures block all capacity; individual staff leave occupies 1 unit of capacity per person.
  const allBusy: Interval[] = [
    ...(busyRows as Interval[]),
    ...mergeStaffLeave(staffLeaveRows),
  ];

  return { allBusy, closureRows: closureRows as Interval[] };
}

/** Every bookable start time for a service, from today to the booking horizon. */
export async function getAvailability(durationMinutes: number) {
  const [settings, hours] = await Promise.all([
    getBusinessSettings(),
    getBusinessHours(),
  ]);
  const firstDay = todayKey();
  const lastDay = addDaysToKey(firstDay, settings.maxAdvanceDays);
  const rangeStart = businessDayRange(firstDay)?.start as Date;
  const rangeEnd = businessDayRange(lastDay)?.end as Date;

  const { allBusy, closureRows } = await loadBusyAndClosures(
    rangeStart,
    rangeEnd,
    settings.bufferMinutes,
  );

  const rules = {
    durationMinutes,
    intervalMinutes: settings.slotIntervalMinutes,
    bufferMinutes: settings.bufferMinutes,
    capacity: settings.concurrentBookings,
    earliestStart: new Date(Date.now() + settings.minNoticeHours * 3_600_000),
    timeZone: businessTimeZone,
  };

  const days: DayAvailability[] = [];
  for (let day = firstDay; day <= lastDay; day = addDaysToKey(day, 1)) {
    const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
    const dayHours = hours.filter((range) => range.weekday === weekday);
    if (dayHours.length === 0) continue;
    const slots = slotsForDay(day, dayHours, allBusy, closureRows, rules);
    if (slots.length > 0) {
      days.push({ day, slots: slots.map((slot) => slot.toISOString()) });
    }
  }
  return days;
}

/** Re-checked at submit time: is this exact start still free? */
export async function isSlotAvailable(durationMinutes: number, start: Date) {
  const [settings, hours] = await Promise.all([
    getBusinessSettings(),
    getBusinessHours(),
  ]);
  const day = businessDayKey(start);
  const firstDay = todayKey();
  const lastDay = addDaysToKey(firstDay, settings.maxAdvanceDays);
  if (day < firstDay || day > lastDay) return false;

  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  const dayHours = hours.filter((range) => range.weekday === weekday);
  if (dayHours.length === 0) return false;

  const range = businessDayRange(day);
  if (!range) return false;

  const { allBusy, closureRows } = await loadBusyAndClosures(
    range.start,
    range.end,
    settings.bufferMinutes,
  );

  const rules = {
    durationMinutes,
    intervalMinutes: settings.slotIntervalMinutes,
    bufferMinutes: settings.bufferMinutes,
    capacity: settings.concurrentBookings,
    earliestStart: new Date(Date.now() + settings.minNoticeHours * 3_600_000),
    timeZone: businessTimeZone,
  };

  const slots = slotsForDay(day, dayHours, allBusy, closureRows, rules);
  const targetMs = start.getTime();
  return slots.some((slot) => slot.getTime() === targetMs);
}
