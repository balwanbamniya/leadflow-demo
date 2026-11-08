import { TZDate } from "@date-fns/tz";
import { addDays, format } from "date-fns";

/**
 * The single timezone every appointment, calendar day and "today" is read in.
 * NEXT_PUBLIC_ so client components (form prefill) agree with the server;
 * moves into business settings in a later phase.
 */
export const businessTimeZone =
  process.env.NEXT_PUBLIC_BUSINESS_TIMEZONE || "Asia/Kolkata";

const LOCAL_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A `datetime-local` value ("2026-10-23T14:30") is wall-clock time in the business timezone, not the server's. */
export function parseBusinessDateTime(
  value: string,
  timeZone = businessTimeZone,
): Date | null {
  const match = LOCAL_DATE_TIME.exec(value);
  if (!match) return null;
  const [, year, month, day, hours, minutes] = match.map(Number);
  const zoned = new TZDate(year, month - 1, day, hours, minutes, timeZone);
  return Number.isNaN(zoned.getTime()) ? null : new Date(zoned.getTime());
}

/** Inverse of `parseBusinessDateTime`, for prefilling `datetime-local` inputs. */
export function toBusinessInputValue(date: Date, timeZone = businessTimeZone) {
  return format(new TZDate(date, timeZone), "yyyy-MM-dd'T'HH:mm");
}

/** "2026-10-23" — the business-timezone calendar day an instant falls on. */
export function businessDayKey(date: Date, timeZone = businessTimeZone) {
  return format(new TZDate(date, timeZone), "yyyy-MM-dd");
}

export function todayKey(timeZone = businessTimeZone) {
  return businessDayKey(new Date(), timeZone);
}

/** Midnight at the start of a "yyyy-MM-dd" business day, as an instant. */
export function startOfBusinessDay(
  dayKey: string,
  timeZone = businessTimeZone,
) {
  const match = DATE_ONLY.exec(dayKey);
  if (!match) return null;
  const [, year, month, day] = match.map(Number);
  const zoned = new TZDate(year, month - 1, day, timeZone);
  return Number.isNaN(zoned.getTime()) ? null : new Date(zoned.getTime());
}

/** [start, end) instants covering one business day. */
export function businessDayRange(dayKey: string, timeZone = businessTimeZone) {
  const start = startOfBusinessDay(dayKey, timeZone);
  if (!start) return null;
  const nextDay = format(addDays(new TZDate(start, timeZone), 1), "yyyy-MM-dd");
  const end = startOfBusinessDay(nextDay, timeZone) as Date;
  return { start, end };
}

/** "2026-10" for the business-timezone month containing `date`. */
export function businessMonthKey(date: Date, timeZone = businessTimeZone) {
  return format(new TZDate(date, timeZone), "yyyy-MM");
}

/** Shifts a "yyyy-MM" key by whole months. */
export function shiftMonthKey(monthKey: string, delta: number) {
  const [year, month] = monthKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function isMonthKey(value: string | undefined): value is string {
  return Boolean(value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value));
}

export function isDayKey(value: string | undefined): value is string {
  return Boolean(value && DATE_ONLY.test(value) && startOfBusinessDay(value));
}

/** "2026-10-23" + 14 → "2026-11-06" (pure calendar arithmetic). */
export function addDaysToKey(dayKey: string, days: number) {
  const [year, month, day] = dayKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

/** Shifts a `datetime-local` value by whole minutes as wall-clock arithmetic ("…T09:30" + 90 → "…T11:00"). */
export function addMinutesToInputValue(value: string, minutes: number) {
  const match = LOCAL_DATE_TIME.exec(value);
  if (!match) return value;
  const [, year, month, day, hours, mins] = match.map(Number);
  const shifted = new Date(
    Date.UTC(year, month - 1, day, hours, mins + minutes),
  );
  return shifted.toISOString().slice(0, 16);
}
