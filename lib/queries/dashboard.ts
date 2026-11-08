import { and, asc, desc, eq, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  appointments,
  leadStatus,
  leads,
  payments,
} from "@/db/schema";
import {
  addDaysToKey,
  businessDayRange,
  businessMonthKey,
  businessTimeZone,
  shiftMonthKey,
  startOfBusinessDay,
  todayKey,
} from "@/lib/time";

/** Midnight on the 1st of a business-timezone month. */
function monthStart(monthKey: string) {
  return startOfBusinessDay(`${monthKey}-01`) as Date;
}

const monthLabelFormat = new Intl.DateTimeFormat("en-IN", {
  month: "short",
  year: "2-digit",
  timeZone: "UTC",
});

const OPEN_APPOINTMENT_STATUSES = ["scheduled", "confirmed"] as const;

export async function getLeadStats() {
  const startOfMonth = monthStart(businessMonthKey(new Date()));

  const [[{ totalThisMonth }], [{ total, won }]] = await Promise.all([
    db
      .select({ totalThisMonth: sql<number>`count(*)::int` })
      .from(leads)
      .where(gte(leads.createdAt, startOfMonth)),
    db
      .select({
        total: sql<number>`count(*)::int`,
        won: sql<number>`count(*) filter (where ${leads.status} = 'won')::int`,
      })
      .from(leads),
  ]);

  const conversionRate = total > 0 ? Math.round((won / total) * 1000) / 10 : 0;

  return { totalThisMonth, conversionRate, totalLeads: total, wonLeads: won };
}

export async function getPipelineStats() {
  const rows = await db
    .select({ status: leads.status, count: sql<number>`count(*)::int` })
    .from(leads)
    .groupBy(leads.status);

  const counts = new Map(rows.map((row) => [row.status, row.count]));
  return leadStatus.enumValues.map((status) => ({
    status,
    count: counts.get(status) ?? 0,
  }));
}

export async function getRevenueStats() {
  const currentMonth = businessMonthKey(new Date());
  const startOfMonth = monthStart(currentMonth);
  const firstMonth = shiftMonthKey(currentMonth, -5);
  const sixMonthsAgo = monthStart(firstMonth);
  // Bucket by the business-timezone month, not the database server's.
  // When the money arrived (offline payments carry the stated date).
  const paidAt = sql`coalesce(${payments.paidAt}, ${payments.createdAt})`;
  const paymentMonth = sql<string>`to_char(${paidAt} at time zone ${businessTimeZone}, 'YYYY-MM')`;

  const [[{ thisMonth }], rows] = await Promise.all([
    db
      .select({
        thisMonth: sql<string>`coalesce(sum(${payments.amount}) filter (where ${paidAt} >= ${startOfMonth.toISOString()}::timestamptz), 0)`,
      })
      .from(payments)
      .where(eq(payments.status, "captured")),
    db
      .select({
        month: paymentMonth,
        total: sql<string>`sum(${payments.amount})`,
      })
      .from(payments)
      .where(
        and(
          eq(payments.status, "captured"),
          sql`${paidAt} >= ${sixMonthsAgo.toISOString()}::timestamptz`,
        ),
      )
      // By position: the timezone is a bound parameter, and Postgres won't
      // match two separately-bound copies of the same expression.
      .groupBy(sql`1`)
      .orderBy(sql`1`),
  ]);

  const totals = new Map(rows.map((row) => [row.month, Number(row.total)]));

  const monthly = Array.from({ length: 6 }, (_, i) => {
    const key = shiftMonthKey(firstMonth, i);
    const [year, month] = key.split("-").map(Number);
    return {
      month: monthLabelFormat.format(new Date(Date.UTC(year, month - 1, 1))),
      total: totals.get(key) ?? 0,
    };
  });

  return { thisMonth: Number(thisMonth), monthly };
}

const upcomingAppointment = () =>
  and(
    gte(appointments.startTime, new Date()),
    inArray(appointments.status, OPEN_APPOINTMENT_STATUSES),
  );

export async function getUpcomingAppointments() {
  return db.query.appointments.findMany({
    where: upcomingAppointment(),
    orderBy: asc(appointments.startTime),
    limit: 5,
    with: { customer: true },
  });
}

export async function getUpcomingAppointmentsCount() {
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(appointments)
    .where(upcomingAppointment());
  return count;
}

export async function getRecentActivity() {
  return db.query.activityLogs.findMany({
    orderBy: desc(activityLogs.createdAt),
    limit: 10,
    with: { user: true },
  });
}

const OPEN_LEAD_STATUSES = ["new", "contacted", "quote_sent"] as const;

/** A team member's day: their schedule, their open leads, and leads nobody has picked up. */
export async function getStaffDashboard(staffId: string) {
  const today = businessDayRange(todayKey());
  const weekEnd = startOfBusinessDay(addDaysToKey(todayKey(), 7)) as Date;
  const mine = eq(appointments.staffId, staffId);
  const open = inArray(appointments.status, OPEN_APPOINTMENT_STATUSES);

  const [todaysAppointments, [{ count: weekCount }], myLeads, unassigned] =
    await Promise.all([
      db.query.appointments.findMany({
        where: and(
          mine,
          open,
          gte(appointments.startTime, today?.start ?? new Date()),
          lt(appointments.startTime, today?.end ?? new Date()),
        ),
        orderBy: asc(appointments.startTime),
        with: { customer: { columns: { id: true, name: true } } },
      }),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(appointments)
        .where(
          and(
            mine,
            open,
            gte(appointments.startTime, new Date()),
            lt(appointments.startTime, weekEnd),
          ),
        ),
      db.query.leads.findMany({
        where: and(
          eq(leads.assignedTo, staffId),
          inArray(leads.status, OPEN_LEAD_STATUSES),
        ),
        orderBy: desc(leads.updatedAt),
        limit: 8,
      }),
      db.query.leads.findMany({
        where: and(
          isNull(leads.assignedTo),
          inArray(leads.status, OPEN_LEAD_STATUSES),
        ),
        orderBy: desc(leads.createdAt),
        limit: 8,
      }),
    ]);

  return { todaysAppointments, weekCount, myLeads, unassigned };
}

const SOURCE_ORDER = [
  "website",
  "whatsapp",
  "email",
  "phone",
  "referral",
  "direct",
  "other",
] as const;

/** Where enquiries came from (last 90 days) and how many of each were won. */
export async function getLeadSourceStats(days = 90) {
  const since = new Date(Date.now() - days * 86_400_000);
  const rows = await db
    .select({
      source: leads.source,
      total: sql<number>`count(*)::int`,
      won: sql<number>`(count(*) filter (where ${leads.status} = 'won'))::int`,
    })
    .from(leads)
    .where(gte(leads.createdAt, since))
    .groupBy(leads.source);
  const bySource = new Map(rows.map((row) => [row.source, row]));
  return SOURCE_ORDER.map((source) => ({
    source,
    total: bySource.get(source)?.total ?? 0,
    won: bySource.get(source)?.won ?? 0,
  })).filter((row) => row.total > 0);
}

/**
 * Speed-to-lead over the last 30 days: average hours from enquiry to the
 * team's first touch, the share answered within an hour, and enquiries
 * still waiting after a day.
 */
export async function getSpeedToLead(days = 30) {
  const since = new Date(Date.now() - days * 86_400_000);
  const dayAgo = new Date(Date.now() - 86_400_000);
  const responseHours = sql`extract(epoch from (${leads.firstResponseAt} - ${leads.createdAt})) / 3600`;
  const [row] = await db
    .select({
      avgHours: sql<
        string | null
      >`avg(${responseHours}) filter (where ${leads.firstResponseAt} is not null)`,
      withinHour: sql<number>`(count(*) filter (where ${responseHours} <= 1))::int`,
      responded: sql<number>`(count(*) filter (where ${leads.firstResponseAt} is not null))::int`,
      waiting: sql<number>`(count(*) filter (where ${leads.firstResponseAt} is null and ${leads.status} = 'new' and ${leads.createdAt} < ${dayAgo.toISOString()}::timestamptz))::int`,
    })
    .from(leads)
    .where(gte(leads.createdAt, since));
  return {
    avgHours: row.avgHours === null ? null : Number(row.avgHours),
    withinHourShare:
      row.responded > 0
        ? Math.round((row.withinHour / row.responded) * 100)
        : null,
    waiting: row.waiting,
  };
}

/** Expected value of open leads that have one. */
export async function getPipelineValue() {
  const [row] = await db
    .select({
      value: sql<string>`coalesce(sum(${leads.estimatedValue}), 0)`,
      valued: sql<number>`(count(${leads.estimatedValue}))::int`,
    })
    .from(leads)
    .where(inArray(leads.status, ["new", "contacted", "quote_sent"]));
  return { value: Number(row.value), valued: row.valued };
}
