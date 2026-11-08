import { addDays, format } from "date-fns";
import { and, eq, gte, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { createElement } from "react";
import { db } from "@/db";
import { appointments, invoices, quotes, user } from "@/db/schema";
import { AppointmentReminderEmail } from "@/emails/appointment-reminder";
import { DailyDigestEmail } from "@/emails/daily-digest";
import { appUrl, getBusinessSettings, toEmailBrand } from "@/lib/business";
import { sendEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { formatDate, formatDateTime, formatTime } from "@/lib/format";
import {
  PAYABLE_INVOICE_STATUSES,
  reminderDueToday,
} from "@/lib/invoice-state";
import { appointmentScope, scoped } from "@/lib/permissions";
import { invoicePaid } from "@/lib/queries/payments";
import { countPendingRequests } from "@/lib/queries/requests";
import { dueTasksFor } from "@/lib/queries/tasks";
import { pruneExpiredRateLimits } from "@/lib/rate-limit";
import { sendInvoiceReminder } from "@/lib/receipts";
import { businessDayKey, businessDayRange, todayKey } from "@/lib/time";
import {
  pruneWebhookPayloads,
  retryFailedWebhooks,
} from "@/lib/webhooks/idempotency";

export const maxDuration = 300;

const CONCURRENCY = 5;

/** Runs async work across `items` with at most `limit` in-flight promises. */
async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  const workerCount = Math.min(Math.max(1, limit), items.length);

  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (nextIndex < items.length) {
        const index = nextIndex;
        nextIndex += 1;
        const item = items[index];
        if (item !== undefined) {
          results[index] = await worker(item);
        }
      }
    }),
  );

  return results;
}

/**
 * Runs once a day (Vercel Hobby's limit), so each job works on whole
 * business-timezone days rather than a rolling window.
 */
async function sendTomorrowsReminders() {
  const today = todayKey();
  const tomorrow = format(
    addDays(new Date(`${today}T12:00:00Z`), 1),
    "yyyy-MM-dd",
  );
  const range = businessDayRange(tomorrow);
  if (!range) return { checked: 0, sent: 0 };

  const upcoming = await db.query.appointments.findMany({
    where: and(
      gte(appointments.startTime, range.start),
      lt(appointments.startTime, range.end),
      inArray(appointments.status, ["scheduled", "confirmed"]),
      isNull(appointments.reminderSentAt),
    ),
    with: { customer: true },
  });

  const brand = toEmailBrand(await getBusinessSettings());
  const outcomes = await mapWithConcurrency(
    upcoming,
    CONCURRENCY,
    async (appointment) => {
      // Reminders respect the customer's email preference from the portal.
      if (!appointment.customer?.emailNotifications) return false;
      const result = await sendEmail({
        to: appointment.customer.email,
        subject: `Reminder: ${appointment.title} tomorrow`,
        react: createElement(AppointmentReminderEmail, {
          brand,
          customerName: appointment.customer.name,
          title: appointment.title,
          serviceType: appointment.serviceType,
          startTime: formatDateTime(appointment.startTime),
        }),
      });
      if (!result.ok) return false;
      // Only marked once delivered, so a failed send is retried on the next run.
      await db
        .update(appointments)
        .set({ reminderSentAt: new Date() })
        .where(eq(appointments.id, appointment.id));
      return true;
    },
  );

  return {
    checked: upcoming.length,
    sent: outcomes.filter(Boolean).length,
  };
}

/** Sent invoices past their due date (business-timezone date) become overdue. */
async function markOverdueInvoices(today: string) {
  const flipped = await db
    .update(invoices)
    .set({ status: "overdue" })
    .where(and(eq(invoices.status, "sent"), lt(invoices.dueDate, today)))
    .returning({ id: invoices.id });
  return flipped.length;
}

/** Quotes nobody answered before their valid-until date lapse to expired. */
async function expireQuotes(today: string) {
  const expired = await db
    .update(quotes)
    .set({ status: "expired" })
    .where(and(eq(quotes.status, "sent"), lt(quotes.validUntil, today)))
    .returning({ id: quotes.id });
  return expired.length;
}

/** Before, on, and after the due date — the schedule lives in reminderDueToday. */
async function sendInvoiceReminders(today: string) {
  const settings = await getBusinessSettings();
  if (!settings.autoInvoiceReminders) return { checked: 0, sent: 0 };

  const balanceExpr = sql<string>`(${invoices.total} - ${invoicePaid})`;
  const open = await db
    .select({
      id: invoices.id,
      status: invoices.status,
      dueDate: invoices.dueDate,
      reminderCount: invoices.reminderCount,
      lastReminderAt: invoices.lastReminderAt,
      balance: balanceExpr,
    })
    .from(invoices)
    .where(
      and(
        inArray(invoices.status, [...PAYABLE_INVOICE_STATUSES]),
        sql`${balanceExpr} > 0`,
      ),
    );

  const outcomes = await mapWithConcurrency(
    open,
    CONCURRENCY,
    async (invoice) => {
      const kind = reminderDueToday(
        {
          status: invoice.status,
          dueDate: invoice.dueDate,
          reminderCount: invoice.reminderCount,
          lastReminderAt: invoice.lastReminderAt,
          balance: Number(invoice.balance),
        },
        today,
        invoice.lastReminderAt ? businessDayKey(invoice.lastReminderAt) : null,
      );
      if (!kind) return false;
      const result = await sendInvoiceReminder(invoice.id, kind);
      return result.ok;
    },
  );
  return {
    checked: open.length,
    sent: outcomes.filter(Boolean).length,
  };
}

const digestDateFormat = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** Each active team member's morning email: today's jobs, tasks due, waiting requests. Skipped when empty or already sent today. */
async function sendDailyDigests(today: string) {
  const range = businessDayRange(today);
  if (!range) return { checked: 0, sent: 0 };
  const team = await db.query.user.findMany({
    where: and(
      inArray(user.role, ["owner", "staff"]),
      isNull(user.deactivatedAt),
      or(isNull(user.digestSentOn), lt(user.digestSentOn, today)),
    ),
    columns: { id: true, name: true, email: true, role: true },
  });
  const brand = toEmailBrand(await getBusinessSettings());
  const outcomes = await mapWithConcurrency(
    team,
    CONCURRENCY,
    async (member) => {
      const actor = { id: member.id, role: member.role };
      const [jobs, due, pending] = await Promise.all([
        db.query.appointments.findMany({
          where: scoped(
            appointmentScope(actor),
            // Owners see the whole day; staff only their own jobs.
            member.role === "owner"
              ? undefined
              : eq(appointments.staffId, member.id),
            gte(appointments.startTime, range.start),
            lt(appointments.startTime, range.end),
            inArray(appointments.status, ["scheduled", "confirmed"]),
          ),
          orderBy: appointments.startTime,
          with: { customer: { columns: { name: true } } },
        }),
        dueTasksFor(member.id),
        countPendingRequests(actor),
      ]);
      if (jobs.length === 0 && due.length === 0 && pending === 0) return false;

      const result = await sendEmail({
        to: member.email,
        subject: `Your day: ${jobs.length} job${jobs.length === 1 ? "" : "s"}, ${due.length} task${due.length === 1 ? "" : "s"}`,
        react: createElement(DailyDigestEmail, {
          brand,
          name: member.name,
          dateLabel: digestDateFormat.format(new Date(`${today}T12:00:00Z`)),
          appointments: jobs.map((job) => ({
            label: `${formatTime(job.startTime)} · ${job.customer?.name ?? "Customer"}`,
            detail: job.serviceType,
          })),
          tasks: due.map((task) => ({
            label: task.title,
            detail:
              task.dueDate < today ? `due ${formatDate(task.dueDate)}` : null,
          })),
          overdueCount: due.filter((task) => task.dueDate < today).length,
          pendingRequests: pending,
          dashboardUrl: appUrl("/dashboard"),
        }),
      });
      if (!result.ok) return false;

      await db
        .update(user)
        .set({ digestSentOn: today })
        .where(eq(user.id, member.id));
      return true;
    },
  );
  return {
    checked: team.length,
    sent: outcomes.filter(Boolean).length,
  };
}

/** Deletes expired rate-limit windows (> 24h) and scrubs processed webhook payloads (> 30d). */
async function pruneSystemTables() {
  const [rateLimitsDeleted, webhookPayloadsScrubbed] = await Promise.all([
    pruneExpiredRateLimits(),
    pruneWebhookPayloads(),
  ]);
  return { rateLimitsDeleted, webhookPayloadsScrubbed };
}

type StageOutcome<T> = { ok: true; value: T } | { ok: false; error: string };

async function runStages<T extends Record<string, () => Promise<unknown>>>(
  stages: T,
) {
  const entries = Object.entries(stages);
  const settled = await Promise.allSettled(entries.map(([, fn]) => fn()));
  const results = {} as {
    [K in keyof T]: StageOutcome<Awaited<ReturnType<T[K]>>>;
  };
  let anyFailed = false;

  settled.forEach((outcome, index) => {
    const key = entries[index]?.[0] as keyof T;
    if (outcome.status === "fulfilled") {
      results[key] = {
        ok: true,
        value: outcome.value as Awaited<ReturnType<T[typeof key]>>,
      };
    } else {
      anyFailed = true;
      const message =
        outcome.reason instanceof Error
          ? outcome.reason.message
          : String(outcome.reason);
      console.error(`Daily cron stage "${String(key)}" failed`, outcome.reason);
      results[key] = { ok: false, error: message };
    }
  });

  return { results, anyFailed };
}

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (!env.CRON_SECRET || authHeader !== `Bearer ${env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const today = todayKey();
  // Overdue first, so today's reminders already use the "overdue" wording.
  const preStages = await runStages({
    overdue: () => markOverdueInvoices(today),
    expiredQuotes: () => expireQuotes(today),
  });

  const mainStages = await runStages({
    reminders: sendTomorrowsReminders,
    invoiceReminders: () => sendInvoiceReminders(today),
    digests: () => sendDailyDigests(today),
    webhooksRetried: retryFailedWebhooks,
    prune: pruneSystemTables,
  });

  const anyFailed = preStages.anyFailed || mainStages.anyFailed;
  return NextResponse.json(
    {
      ok: !anyFailed,
      ...preStages.results,
      ...mainStages.results,
    },
    { status: anyFailed ? 207 : 200 },
  );
}

export const POST = GET;
