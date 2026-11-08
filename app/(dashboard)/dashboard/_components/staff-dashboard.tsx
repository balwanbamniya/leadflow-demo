import Link from "next/link";
import { claimLead } from "@/actions/leads";
import { MutationForm } from "@/components/mutation-form";
import { PageHeader } from "@/components/page-header";
import { RecordList, RecordRow } from "@/components/record-row";
import { RequestsBanner } from "@/components/requests-banner";
import { StatCard } from "@/components/stat-card";
import { LeadStatusBadge } from "@/components/status-badge";
import { DueTodayCard } from "@/components/tasks/due-today-card";
import {
  Card,
  CardContent,
  CardEyebrow,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDate, formatTime } from "@/lib/format";
import { getStaffDashboard } from "@/lib/queries/dashboard";
import { countPendingRequests } from "@/lib/queries/requests";

/** "My day" for a team member: no company revenue or audit trail, just their work. */
export async function StaffDashboard({
  user,
}: {
  user: { id: string; name: string };
}) {
  const [{ todaysAppointments, weekCount, myLeads, unassigned }, pending] =
    await Promise.all([
      getStaffDashboard(user.id),
      countPendingRequests({ id: user.id, role: "staff" }),
    ]);

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="§ I — My day"
        title="Dashboard"
        description={`Good to see you, ${user.name}. Here's what's on your plate.`}
      />

      <RequestsBanner count={pending} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          index={1}
          label="My jobs today"
          value={todaysAppointments.length}
        />
        <StatCard index={2} label="Jobs next 7 days" value={weekCount} />
        <StatCard index={3} label="My open leads" value={myLeads.length} />
        <StatCard
          index={4}
          label="Waiting to be claimed"
          value={unassigned.length}
        />
      </div>

      <div className="grid-swiss">
        <Card variant="arched" className="col-span-12 lg:col-span-5">
          <CardHeader>
            <CardEyebrow>Today</CardEyebrow>
            <CardTitle>My schedule</CardTitle>
          </CardHeader>
          <CardContent>
            <RecordList
              isEmpty={todaysAppointments.length === 0}
              emptyText="Nothing booked for you today."
            >
              {todaysAppointments.map((appointment) => (
                <RecordRow
                  key={appointment.id}
                  href={`/appointments/${appointment.id}`}
                  title={`${formatTime(appointment.startTime)} · ${appointment.customer?.name ?? "Customer"}`}
                  meta={appointment.serviceType}
                />
              ))}
            </RecordList>
          </CardContent>
        </Card>

        <Card className="col-span-12 lg:col-span-7">
          <CardHeader>
            <CardEyebrow>Pipeline</CardEyebrow>
            <CardTitle>My open leads</CardTitle>
          </CardHeader>
          <CardContent>
            <RecordList
              isEmpty={myLeads.length === 0}
              emptyText="No open leads assigned to you."
            >
              {myLeads.map((lead) => (
                <RecordRow
                  key={lead.id}
                  href={`/leads/${lead.id}`}
                  title={lead.name}
                  meta={`${lead.serviceRequested ?? "General enquiry"} · updated ${formatDate(lead.updatedAt)}`}
                  trailing={<LeadStatusBadge status={lead.status} />}
                />
              ))}
            </RecordList>
          </CardContent>
        </Card>
        <DueTodayCard userId={user.id} className="col-span-12" />
      </div>

      <section className="space-y-4" aria-labelledby="unassigned-heading">
        <div className="flex items-end justify-between gap-4">
          <h2
            id="unassigned-heading"
            className="font-display text-xl font-bold tracking-tight"
          >
            New enquiries nobody has picked up
          </h2>
          <Link href="/leads" className="eyebrow text-link hover:underline">
            All leads
          </Link>
        </div>
        <Card>
          <CardContent>
            <RecordList
              isEmpty={unassigned.length === 0}
              emptyText="Every enquiry has an owner."
            >
              {unassigned.map((lead) => (
                <RecordRow
                  key={lead.id}
                  href={`/leads/${lead.id}`}
                  title={lead.name}
                  meta={`${lead.serviceRequested ?? "General enquiry"} · ${formatDate(lead.createdAt)}`}
                  trailing={
                    <MutationForm
                      action={claimLead.bind(null, lead.id)}
                      label="Claim"
                      successMessage="Lead assigned to you"
                    />
                  }
                />
              ))}
            </RecordList>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
