import { CURRENCIES, isCurrencyCode } from "@/lib/currencies";
import { businessDayKey, businessTimeZone } from "@/lib/time";

const moneyFormats = new Map<string, Intl.NumberFormat>();

function moneyFormat(currency: string) {
  let format = moneyFormats.get(currency);
  if (!format) {
    format = new Intl.NumberFormat(
      isCurrencyCode(currency) ? CURRENCIES[currency].locale : "en-IN",
      {
        style: "currency",
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      },
    );
    moneyFormats.set(currency, format);
  }
  return format;
}

const dateParts = {
  day: "2-digit",
  month: "short",
  year: "numeric",
} as const;

const dateFormat = new Intl.DateTimeFormat("en-IN", {
  ...dateParts,
  timeZone: businessTimeZone,
});

/** `YYYY-MM-DD` columns parse as UTC midnight, so they're formatted in UTC to keep the calendar day. */
const dateOnlyFormat = new Intl.DateTimeFormat("en-IN", {
  ...dateParts,
  timeZone: "UTC",
});

const dateTimeFormat = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: businessTimeZone,
});

const timeFormat = new Intl.DateTimeFormat("en-IN", {
  timeStyle: "short",
  timeZone: businessTimeZone,
});

/**
 * ₹1,23,456.00 / $123,456.00 — accepts the numeric strings Drizzle returns
 * for `numeric`. Pass the business currency from settings.
 */
export function formatMoney(
  value: string | number | null | undefined,
  currency = "INR",
) {
  const amount = typeof value === "string" ? Number.parseFloat(value) : value;
  return moneyFormat(currency).format(
    Number.isFinite(amount) ? (amount as number) : 0,
  );
}

/** 07 Mar 2026 — accepts Date objects or ISO/`YYYY-MM-DD` strings. */
export function formatDate(value: Date | string | null | undefined) {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? dateOnlyFormat.format(date)
    : dateFormat.format(date);
}

/** 7 Mar 2026, 2:30 pm — in the business timezone, wherever the code runs. */
export function formatDateTime(value: Date) {
  return dateTimeFormat.format(value);
}

/** 2:30 pm — in the business timezone. */
export function formatTime(value: Date) {
  return timeFormat.format(value);
}

export function initials(name: string | null | undefined) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

/** Roman numerals for Secession-style section indices (1 → I). */
export function toRoman(value: number) {
  const table: [number, string][] = [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let rest = value;
  let out = "";
  for (const [n, glyph] of table) {
    while (rest >= n) {
      out += glyph;
      rest -= n;
    }
  }
  return out;
}

const shortDayFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  timeZone: businessTimeZone,
});

/** Inbox-style stamp: the time today, "12 Oct" this year, the full date before that. */
export function formatListTime(value: Date, now = new Date()) {
  const day = businessDayKey(value);
  if (day === businessDayKey(now)) return formatTime(value);
  if (day.slice(0, 4) === businessDayKey(now).slice(0, 4)) {
    return shortDayFormat.format(value);
  }
  return formatDate(value);
}
