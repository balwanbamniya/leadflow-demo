/** Invoices a customer can still pay (sent, or past due). */
export const PAYABLE_INVOICE_STATUSES = ["sent", "overdue"] as const;

export function isPayableStatus(status: string) {
  return (PAYABLE_INVOICE_STATUSES as readonly string[]).includes(status);
}

export type ReminderInput = {
  status: string;
  dueDate: string | null;
  reminderCount: number;
  lastReminderAt: Date | null;
  balance: number;
};

const DAY_MS = 86_400_000;

function daysBetween(fromDay: string, toDay: string) {
  return Math.round(
    (Date.parse(`${toDay}T00:00:00Z`) - Date.parse(`${fromDay}T00:00:00Z`)) /
      DAY_MS,
  );
}

/**
 * Which payment reminder (if any) an invoice is due today: a nudge three
 * days before it falls due, one on the day, then weekly while overdue — at
 * most five in all. Pure, so the daily cron's schedule is unit-tested.
 */
export function reminderDueToday(
  invoice: ReminderInput,
  today: string,
  lastReminderDay: string | null,
): "upcoming" | "due" | "overdue" | null {
  if (!isPayableStatus(invoice.status) || invoice.balance <= 0) return null;
  if (!invoice.dueDate || invoice.reminderCount >= 5) return null;
  if (lastReminderDay === today) return null;

  const daysToDue = daysBetween(today, invoice.dueDate);
  if (daysToDue === 3) return "upcoming";
  if (daysToDue === 0) return "due";
  if (daysToDue < 0) {
    const sinceLast = lastReminderDay
      ? daysBetween(lastReminderDay, today)
      : Infinity;
    return sinceLast >= 7 ? "overdue" : null;
  }
  return null;
}
