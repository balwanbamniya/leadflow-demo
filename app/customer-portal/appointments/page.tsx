import { eq } from "drizzle-orm";
import Link from "next/link";
import { cancelMyAppointment } from "@/actions/customer-portal";
import { MutationForm } from "@/components/mutation-form";
import { PageHeader } from "@/components/page-header";
import { RecordList, RecordRow } from "@/components/record-row";
import { SectionHeading } from "@/components/section-heading";
import { GenericStatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { appointments } from "@/db/schema";
import { getBusinessSettings } from "@/lib/business";
import { getPortalCustomer } from "@/lib/customer-profile";
import {
  appointmentStatusLabels,
  appointmentStatusVariants,
} from "@/lib/status-maps";
import { businessTimeZone } from "@/lib/time";

const dateTimeFormat = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: businessTimeZone,
});

export default async function CustomerAppointmentsPage() {
  const { customer } = await getPortalCustomer();

  const all = customer
    ? await db
        .select()
        .from(appointments)
        .where(eq(appointments.customerId, customer.id))
    : [];

  const now = new Date();
  const { minNoticeHours } = await getBusinessSettings();
  const cutoff = now.getTime() + minNoticeHours * 3_600_000;
  const cancellable = (appointment: (typeof all)[number]) =>
    ["pending", "scheduled", "confirmed"].includes(appointment.status) &&
    appointment.startTime.getTime() > cutoff;
  const upcoming = all
    .filter((a) => a.startTime >= now)
    .sort((a, b) => a.startTime.getTime() - b.startTime.getTime());
  const past = all
    .filter((a) => a.startTime < now)
    .sort((a, b) => b.startTime.getTime() - a.startTime.getTime());

  const renderRows = (rows: typeof upcoming) =>
    rows.map((appointment) => (
      <RecordRow
        key={appointment.id}
        title={appointment.serviceType}
        meta={dateTimeFormat.format(appointment.startTime)}
        trailing={
          <div className="flex items-center gap-2">
            <GenericStatusBadge
              status={appointment.status}
              labels={appointmentStatusLabels}
              variants={appointmentStatusVariants}
            />
            {cancellable(appointment) && (
              <MutationForm
                action={cancelMyAppointment.bind(null, appointment.id)}
                label="Cancel"
                successMessage="Booking cancelled"
                variant="ghost"
              />
            )}
          </div>
        }
      />
    ));

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Client portal"
        title="Appointments"
        actions={
          <Button
            nativeButton={false}
            render={<Link href="/customer-portal/book" />}
          >
            Book a time
          </Button>
        }
      />

      <section aria-labelledby="upcoming-heading" className="space-y-2">
        <SectionHeading>
          <span id="upcoming-heading">Upcoming</span>
        </SectionHeading>
        <RecordList
          isEmpty={upcoming.length === 0}
          emptyText="No upcoming appointments."
        >
          {renderRows(upcoming)}
        </RecordList>
      </section>

      <section aria-labelledby="past-heading" className="space-y-2">
        <SectionHeading>
          <span id="past-heading">Past</span>
        </SectionHeading>
        <RecordList
          isEmpty={past.length === 0}
          emptyText="No past appointments."
        >
          {renderRows(past)}
        </RecordList>
      </section>
    </div>
  );
}
