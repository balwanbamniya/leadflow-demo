import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  cancelAppointment,
  completeAppointment,
  markNoShow,
  requestReview,
} from "@/actions/appointments";
import { DetailList } from "@/components/detail-list";
import { MutationForm } from "@/components/mutation-form";
import { PageHeader } from "@/components/page-header";
import { SectionHeading } from "@/components/section-heading";
import { GenericStatusBadge } from "@/components/status-badge";
import { Timeline } from "@/components/timeline";
import {
  Card,
  CardContent,
  CardEyebrow,
  CardHeader,
} from "@/components/ui/card";
import { db } from "@/db";
import { activityLogs, customers, user } from "@/db/schema";
import { getBusinessSettings } from "@/lib/business";
import { parseId, requireStaff } from "@/lib/dal";
import { formatDateTime, formatTime } from "@/lib/format";
import { googleCalendarUrl } from "@/lib/ics";
import { findScopedAppointment } from "@/lib/permissions";
import {
  appointmentStatusLabels,
  appointmentStatusVariants,
} from "@/lib/status-maps";
import { BookingRequestActions } from "../_components/booking-request-actions";
import { NotesForm } from "../_components/notes-form";
import { RescheduleDialog } from "../_components/reschedule-dialog";

function describeActivity(entry: {
  action: string;
  metadata: Record<string, unknown> | null;
}) {
  switch (entry.action) {
    case "created":
      return "Appointment created";
    case "rescheduled":
      return "Appointment rescheduled";
    case "cancelled":
      return "Appointment cancelled";
    case "completed":
      return "Appointment marked completed";
    case "no_show":
      return "Marked as no-show";
    case "review_requested":
      return `Review requested by ${entry.metadata?.channel === "whatsapp" ? "WhatsApp" : "email"}`;
    case "notes_updated":
      return "Notes updated";
    case "requested":
      return "Requested online";
    case "confirmed":
      return "Booking confirmed";
    case "declined":
      return "Request declined";
    case "cancelled_by_customer":
      return "Cancelled by the customer";
    default:
      return entry.action;
  }
}

export default async function AppointmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const viewer = await requireStaff();
  const id = parseId((await params).id);

  const appointment = await findScopedAppointment(viewer, id);
  if (!appointment) notFound();

  const [customer, staff, activity, settings] = await Promise.all([
    db.query.customers.findFirst({
      where: eq(customers.id, appointment.customerId),
    }),
    appointment.staffId
      ? db.query.user.findFirst({ where: eq(user.id, appointment.staffId) })
      : Promise.resolve(undefined),
    db
      .select()
      .from(activityLogs)
      .where(
        and(
          eq(activityLogs.entityType, "appointment"),
          eq(activityLogs.entityId, id),
        ),
      )
      .orderBy(desc(activityLogs.createdAt)),
    getBusinessSettings(),
  ]);

  const isActive = ["pending", "scheduled", "confirmed"].includes(
    appointment.status,
  );
  const teamMembers =
    appointment.status === "pending"
      ? await db
          .select({ id: user.id, name: user.name })
          .from(user)
          .where(
            and(
              inArray(user.role, ["owner", "staff"]),
              isNull(user.deactivatedAt),
            ),
          )
      : [];

  const timeRange = `${formatDateTime(appointment.startTime)} – ${formatTime(appointment.endTime)}`;

  return (
    <div className="space-y-10">
      <PageHeader
        back={{ href: "/appointments", label: "Back to appointments" }}
        eyebrow={appointment.serviceType ?? "Appointment"}
        title={appointment.title}
        meta={
          <GenericStatusBadge
            status={appointment.status}
            labels={appointmentStatusLabels}
            variants={appointmentStatusVariants}
          />
        }
      />

      <div className="grid-swiss items-start">
        <div className="col-span-12 space-y-10 lg:col-span-8">
          <section aria-labelledby="details-heading">
            <SectionHeading>
              <span id="details-heading">Details</span>
            </SectionHeading>
            <DetailList
              className="mt-4"
              items={[
                {
                  label: "Customer",
                  value: customer ? (
                    <Link
                      href={`/customers/${customer.id}`}
                      className="text-link hover:underline"
                    >
                      {customer.name}
                    </Link>
                  ) : undefined,
                },
                { label: "Staff", value: staff?.name ?? "Unassigned" },
                { label: "Service", value: appointment.serviceType },
                {
                  label: "Time",
                  value: (
                    <span className="flex flex-wrap items-baseline gap-x-3">
                      <span className="tabular">{timeRange}</span>
                      <a
                        href={googleCalendarUrl({
                          start: appointment.startTime,
                          end: appointment.endTime,
                          title: `${appointment.serviceType} — ${customer?.name ?? appointment.title}`,
                          details: [
                            customer?.phone && `Phone: ${customer.phone}`,
                            appointment.description,
                          ]
                            .filter(Boolean)
                            .join("\n"),
                          location: settings.address,
                        })}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-link hover:underline"
                      >
                        Add to Google Calendar
                      </a>
                    </span>
                  ),
                },
                ...(appointment.description
                  ? [
                      {
                        label: "Description",
                        value: appointment.description,
                        wide: true,
                      },
                    ]
                  : []),
              ]}
            />
          </section>

          <section aria-labelledby="notes-heading">
            <SectionHeading>
              <span id="notes-heading">Notes</span>
            </SectionHeading>
            <div className="mt-4">
              <NotesForm
                appointmentId={appointment.id}
                notes={appointment.notes}
              />
            </div>
          </section>

          <section aria-labelledby="activity-heading">
            <SectionHeading>
              <span id="activity-heading">Activity</span>
            </SectionHeading>
            <Timeline
              className="mt-4"
              entries={activity.map((entry) => ({
                id: entry.id,
                title: describeActivity(entry),
                at: entry.createdAt,
              }))}
            />
          </section>
        </div>

        {!isActive && (
          <Card size="sm" className="col-span-12 lg:col-span-4">
            <CardHeader>
              <CardEyebrow>After the job</CardEyebrow>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {appointment.status === "completed" ? (
                appointment.reviewRequestedAt ? (
                  <p className="text-muted-foreground">
                    Review requested on{" "}
                    {formatDateTime(appointment.reviewRequestedAt)}.
                  </p>
                ) : settings.googleReviewUrl ? (
                  <MutationForm
                    action={requestReview.bind(null, appointment.id)}
                    label="Ask for a Google review"
                    successMessage="Review request sent"
                    size="default"
                    className="w-full"
                  />
                ) : (
                  <p className="text-muted-foreground">
                    Add your Google review link in{" "}
                    <Link
                      href="/settings?tab=inbox"
                      className="text-link hover:underline"
                    >
                      Settings → Inbox
                    </Link>{" "}
                    to ask happy customers for reviews.
                  </p>
                )
              ) : (
                <p className="text-muted-foreground">
                  This booking is{" "}
                  {appointmentStatusLabels[appointment.status]?.toLowerCase()}.
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {isActive && (
          <Card
            variant="arched"
            size="sm"
            className="col-span-12 lg:col-span-4"
          >
            <CardHeader>
              <CardEyebrow>Actions</CardEyebrow>
            </CardHeader>
            <CardContent className="space-y-2">
              {appointment.status === "pending" && (
                <div className="space-y-2 pb-2">
                  <p className="text-sm text-muted-foreground">
                    Booked online — waiting for confirmation.
                  </p>
                  <BookingRequestActions
                    appointmentId={appointment.id}
                    requestedLabel={formatDateTime(appointment.startTime)}
                    staff={teamMembers}
                    currentUserId={viewer.id}
                  />
                </div>
              )}
              <RescheduleDialog
                appointmentId={appointment.id}
                startTime={appointment.startTime}
                endTime={appointment.endTime}
              />
              <MutationForm
                action={completeAppointment.bind(null, appointment.id)}
                label="Mark completed"
                successMessage="Appointment marked completed"
                size="default"
                className="w-full"
              />
              {appointment.status !== "pending" && (
                <MutationForm
                  action={markNoShow.bind(null, appointment.id)}
                  label="Mark no-show"
                  successMessage="Marked as no-show"
                  size="default"
                  className="w-full"
                />
              )}
              <MutationForm
                action={cancelAppointment.bind(null, appointment.id)}
                label="Cancel appointment"
                successMessage="Appointment cancelled"
                variant="destructive"
                size="default"
                className="w-full"
              />
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
