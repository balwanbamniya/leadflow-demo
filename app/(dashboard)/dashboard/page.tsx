import Link from "next/link";
import { DetailList } from "@/components/detail-list";
import { PageHeader } from "@/components/page-header";
import { RequestsBanner } from "@/components/requests-banner";
import { SectionHeading } from "@/components/section-heading";
import { StatCard } from "@/components/stat-card";
import { DueTodayCard } from "@/components/tasks/due-today-card";
import {
  Card,
  CardContent,
  CardEyebrow,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getBusinessSettings } from "@/lib/business";
import { requireStaff } from "@/lib/dal";
import { formatMoney } from "@/lib/format";
import {
  getLeadSourceStats,
  getLeadStats,
  getPipelineStats,
  getPipelineValue,
  getRecentActivity,
  getRevenueStats,
  getSpeedToLead,
  getUpcomingAppointments,
  getUpcomingAppointmentsCount,
} from "@/lib/queries/dashboard";
import { getReceivables } from "@/lib/queries/payments";
import { countPendingRequests } from "@/lib/queries/requests";
import { businessTimeZone } from "@/lib/time";
import { LeadSourceChart } from "../_components/lead-source-chart";
import { PipelineChart } from "../_components/pipeline-chart";
import { RevenueChart } from "../_components/revenue-chart";
import { StaffDashboard } from "./_components/staff-dashboard";

const timeFormat = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: businessTimeZone,
});

const dayFormat = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  timeZone: businessTimeZone,
});
const monthFormat = new Intl.DateTimeFormat("en-IN", {
  month: "short",
  timeZone: businessTimeZone,
});

/** "12 min", "3.4 h", "2.1 days". */
function formatHours(hours: number | null) {
  if (hours === null) return "—";
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${hours.toFixed(1)} h`;
  return `${(hours / 24).toFixed(1)} days`;
}

function describeActivity(entry: {
  entityType: string;
  action: string;
  metadata: Record<string, unknown> | null;
}) {
  const subject = entry.entityType;
  const a = /^[aeiou]/.test(subject) ? "an" : "a";
  switch (entry.action) {
    case "created":
      return `Created ${a} ${subject}`;
    case "updated":
      return `Updated ${a} ${subject}`;
    case "status_changed":
      return `Changed ${subject} status from ${entry.metadata?.from} to ${entry.metadata?.to}`;
    case "assigned":
      return `Assigned ${a} ${subject}`;
    case "converted":
      return `Converted ${a} ${subject} to a customer`;
    case "deleted":
      return `Deleted ${a} ${subject}`;
    case "file_uploaded":
      return `Uploaded a file to ${a} ${subject}`;
    default:
      return `${entry.action.replaceAll("_", " ")} (${subject})`;
  }
}

export default async function DashboardPage() {
  const user = await requireStaff();
  if (user.role !== "owner") return <StaffDashboard user={user} />;

  const [
    leadStats,
    pipelineStats,
    revenueStats,
    upcoming,
    upcomingCount,
    activity,
    { currency },
    pendingRequests,
    receivables,
    sourceStats,
    speed,
    pipelineValue,
  ] = await Promise.all([
    getLeadStats(),
    getPipelineStats(),
    getRevenueStats(),
    getUpcomingAppointments(),
    getUpcomingAppointmentsCount(),
    getRecentActivity(),
    getBusinessSettings(),
    countPendingRequests(user),
    getReceivables(),
    getLeadSourceStats(),
    getSpeedToLead(),
    getPipelineValue(),
  ]);

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="§ I — Overview"
        title="Dashboard"
        description={`Welcome, ${user.name}. Here's the whole business at a glance.`}
      />

      <RequestsBanner count={pendingRequests} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          index={1}
          label="Leads this month"
          value={leadStats.totalThisMonth}
        />
        <StatCard
          index={2}
          label="Conversion rate"
          value={`${leadStats.conversionRate}%`}
        />
        <StatCard
          index={3}
          label="Revenue this month"
          value={formatMoney(revenueStats.thisMonth, currency)}
        />
        <StatCard
          index={4}
          label="Upcoming appointments"
          value={upcomingCount}
        />
      </div>

      <div className="grid-swiss">
        <Card className="col-span-12 lg:col-span-7">
          <CardHeader>
            <CardEyebrow>Pipeline</CardEyebrow>
            <CardTitle>Leads by stage</CardTitle>
          </CardHeader>
          <CardContent>
            <PipelineChart data={pipelineStats} />
          </CardContent>
        </Card>
        <Card className="col-span-12 lg:col-span-5">
          <CardHeader>
            <CardEyebrow>Revenue</CardEyebrow>
            <CardTitle>Last six months</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <RevenueChart data={revenueStats.monthly} />
            <DetailList
              className="grid-cols-2 sm:grid-cols-3"
              items={[
                {
                  label: "Outstanding",
                  value: formatMoney(receivables.outstanding, currency),
                },
                {
                  label: "Overdue",
                  value:
                    receivables.overdue > 0 ? (
                      <Link
                        href="/invoices?status=overdue"
                        className="text-destructive hover:underline"
                      >
                        {formatMoney(receivables.overdue, currency)}
                      </Link>
                    ) : (
                      formatMoney(0, currency)
                    ),
                },
                {
                  label: "Avg. days to pay",
                  value:
                    receivables.avgDaysToPay === null
                      ? "—"
                      : receivables.avgDaysToPay.toFixed(1),
                },
              ]}
            />
            <Link
              href="/payments"
              className="eyebrow inline-block text-link hover:underline"
            >
              All payments
            </Link>
          </CardContent>
        </Card>
      </div>

      <div className="grid-swiss">
        <Card className="col-span-12 lg:col-span-7">
          <CardHeader>
            <CardEyebrow>Channels · last 90 days</CardEyebrow>
            <CardTitle>Where enquiries come from</CardTitle>
          </CardHeader>
          <CardContent>
            {sourceStats.length === 0 ? (
              <p className="text-sm text-muted-foreground">No enquiries yet.</p>
            ) : (
              <LeadSourceChart data={sourceStats} />
            )}
          </CardContent>
        </Card>
        <Card className="col-span-12 lg:col-span-5">
          <CardHeader>
            <CardEyebrow>Speed to lead · last 30 days</CardEyebrow>
            <CardTitle>How fast we answer</CardTitle>
          </CardHeader>
          <CardContent>
            <DetailList
              className="sm:grid-cols-2"
              items={[
                {
                  label: "Average first reply",
                  value: (
                    <span className="font-display text-2xl font-bold tabular">
                      {formatHours(speed.avgHours)}
                    </span>
                  ),
                },
                {
                  label: "Answered within 1 hour",
                  value: (
                    <span className="font-display text-2xl font-bold tabular">
                      {speed.withinHourShare === null
                        ? "—"
                        : `${speed.withinHourShare}%`}
                    </span>
                  ),
                },
                {
                  label: "Waiting over a day",
                  value:
                    speed.waiting > 0 ? (
                      <Link
                        href="/leads?status=new"
                        className="text-destructive hover:underline"
                      >
                        {speed.waiting} new lead{speed.waiting === 1 ? "" : "s"}
                      </Link>
                    ) : (
                      "None — great"
                    ),
                },
                {
                  label: "Open pipeline",
                  value: `${formatMoney(pipelineValue.value, currency)} (${pipelineValue.valued} valued)`,
                },
              ]}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid-swiss">
        <section
          className="col-span-12 lg:col-span-7"
          aria-labelledby="activity-heading"
        >
          <SectionHeading
            actions={
              <Link
                href="/activity"
                className="eyebrow text-link hover:underline"
              >
                View all
              </Link>
            }
          >
            <span id="activity-heading">Recent activity</span>
          </SectionHeading>
          <ol className="mt-4">
            {activity.map((entry) => (
              <li
                key={entry.id}
                className="grid grid-cols-[6.5rem_1fr] gap-4 border-b border-hairline py-3 text-sm"
              >
                <time
                  dateTime={entry.createdAt.toISOString()}
                  className="tabular text-xs text-muted-foreground"
                >
                  {timeFormat.format(entry.createdAt)}
                </time>
                <p className="text-foreground">
                  <span className="font-medium">
                    {entry.user?.name ?? "Someone"}
                  </span>{" "}
                  <span className="text-muted-foreground">
                    — {describeActivity(entry)}
                  </span>
                </p>
              </li>
            ))}
            {activity.length === 0 && (
              <li className="py-3 text-sm text-muted-foreground">
                No activity yet.
              </li>
            )}
          </ol>
        </section>

        <div className="col-span-12 space-y-6 lg:col-span-5">
          <DueTodayCard userId={user.id} />
          <Card variant="arched">
            <CardHeader>
              <CardEyebrow>Calendar</CardEyebrow>
              <CardTitle>Upcoming appointments</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="divide-y divide-hairline">
                {upcoming.map((appointment) => (
                  <li
                    key={appointment.id}
                    className="flex items-center gap-4 py-3"
                  >
                    <div className="w-12 shrink-0 text-center">
                      <p className="font-display text-2xl leading-none font-bold tabular">
                        {dayFormat.format(appointment.startTime)}
                      </p>
                      <p className="font-nouveau text-xs italic text-info">
                        {monthFormat.format(appointment.startTime)}
                      </p>
                    </div>
                    <div className="min-w-0 text-sm">
                      <Link
                        href={`/customers/${appointment.customerId}`}
                        className="font-medium text-foreground hover:text-link"
                      >
                        {appointment.customer?.name ?? "Unknown customer"}
                      </Link>
                      <p className="truncate text-muted-foreground">
                        {appointment.title} ·{" "}
                        {timeFormat.format(appointment.startTime)}
                      </p>
                    </div>
                  </li>
                ))}
                {upcoming.length === 0 && (
                  <li className="py-3 text-sm text-muted-foreground">
                    No upcoming appointments.
                  </li>
                )}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
