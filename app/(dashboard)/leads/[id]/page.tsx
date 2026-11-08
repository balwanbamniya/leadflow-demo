import { and, desc, eq, inArray } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteFile } from "@/actions/files";
import { claimLead, convertToCustomer, deleteLead } from "@/actions/leads";
import { quickFollowUp } from "@/actions/tasks";
import { AiDraftEmail } from "@/components/ai-draft-email";
import { AiSummarizeButton } from "@/components/ai-summarize-button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { CopyButton } from "@/components/copy-button";
import { DetailList } from "@/components/detail-list";
import { FormField } from "@/components/form-field";
import { StartConversationButtons } from "@/components/inbox/start-conversation-buttons";
import { MutationForm } from "@/components/mutation-form";
import { NotesPanel } from "@/components/notes-panel";
import { PageHeader } from "@/components/page-header";
import { RecordList, RecordRow } from "@/components/record-row";
import { SectionHeading } from "@/components/section-heading";
import { GenericStatusBadge, LeadStatusBadge } from "@/components/status-badge";
import { AddTaskDialog } from "@/components/tasks/add-task-dialog";
import { TaskList } from "@/components/tasks/task-list";
import { Timeline } from "@/components/timeline";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardEyebrow,
  CardHeader,
} from "@/components/ui/card";
import { db } from "@/db";
import {
  activityLogs,
  appointments,
  customers,
  files,
  notes,
  user,
} from "@/db/schema";
import { appUrl, getBusinessSettings } from "@/lib/business";
import { currencySymbol } from "@/lib/currencies";
import { parseId, requireStaff } from "@/lib/dal";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { findDuplicates } from "@/lib/leads";
import { can, findScopedLead } from "@/lib/permissions";
import { toE164 } from "@/lib/phone";
import { tasksFor } from "@/lib/queries/tasks";
import {
  appointmentStatusLabels,
  appointmentStatusVariants,
  channelLabels,
  intentLabels,
  leadSourceLabels,
  leadStatusLabels,
} from "@/lib/status-maps";
import { addDaysToKey, todayKey } from "@/lib/time";
import { AssignSelect } from "../_components/assign-select";
import { EditLeadDialog } from "../_components/edit-lead-dialog";
import { StatusSelect } from "../_components/status-select";

function describeActivity(entry: {
  action: string;
  metadata: Record<string, unknown> | null;
}) {
  switch (entry.action) {
    case "created":
      return "Lead created";
    case "status_changed":
      return `Status changed from ${entry.metadata?.from} to ${entry.metadata?.to}${entry.metadata?.reason ? ` — ${entry.metadata.reason}` : ""}`;
    case "updated":
      return "Details edited";
    case "followup_email_sent":
      return "Follow-up email sent";
    case "assigned":
      return "Lead assigned to a staff member";
    case "converted":
      return "Lead converted to a customer";
    case "deleted":
      return "Lead deleted";
    default:
      return entry.action;
  }
}

export default async function LeadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const viewer = await requireStaff();
  const id = parseId((await params).id);

  const lead = await findScopedLead(viewer, id);
  if (!lead) notFound();

  const [
    assignee,
    customer,
    staff,
    leadActivity,
    attachments,
    bookings,
    leadNotes,
    leadTasks,
    duplicates,
    settings,
  ] = await Promise.all([
    lead.assignedTo
      ? db.query.user.findFirst({ where: eq(user.id, lead.assignedTo) })
      : Promise.resolve(undefined),
    lead.customerId
      ? db.query.customers.findFirst({
          where: eq(customers.id, lead.customerId),
        })
      : Promise.resolve(undefined),
    db
      .select({ id: user.id, name: user.name })
      .from(user)
      .where(inArray(user.role, ["owner", "staff"])),
    db
      .select()
      .from(activityLogs)
      .where(
        and(
          eq(activityLogs.entityType, "lead"),
          eq(activityLogs.entityId, lead.id),
        ),
      )
      .orderBy(desc(activityLogs.createdAt)),
    db.select().from(files).where(eq(files.leadId, lead.id)),
    db.query.appointments.findMany({
      where: eq(appointments.leadId, lead.id),
      orderBy: desc(appointments.startTime),
    }),
    db.query.notes.findMany({
      where: eq(notes.leadId, lead.id),
      orderBy: desc(notes.createdAt),
      with: { author: { columns: { name: true } } },
    }),
    tasksFor(viewer, { leadId: lead.id }),
    findDuplicates({
      id: lead.id,
      email: lead.email,
      phoneE164: lead.phoneE164,
    }),
    getBusinessSettings(),
  ]);
  const trackerUrl = appUrl(`/site/request/${lead.publicToken}`);
  const campaign = [lead.utmSource, lead.utmMedium, lead.utmCampaign]
    .filter(Boolean)
    .join(" / ");

  return (
    <div className="space-y-10">
      <PageHeader
        back={{ href: "/leads", label: "Back to leads" }}
        eyebrow={lead.company ?? "Lead"}
        title={lead.name}
        meta={
          <>
            <LeadStatusBadge status={lead.status} />
            {lead.estimatedValue && (
              <span className="font-display text-sm font-bold tabular text-muted-foreground">
                ~{formatMoney(lead.estimatedValue, settings.currency)}
              </span>
            )}
          </>
        }
        actions={
          <>
            <EditLeadDialog
              lead={lead}
              currencySymbol={currencySymbol(settings.currency)}
            />
            <CopyButton value={trackerUrl} label="Customer link" />
          </>
        }
      />

      <div className="grid-swiss items-start">
        <div className="col-span-12 space-y-10 lg:col-span-8">
          <section aria-labelledby="contact-heading">
            <SectionHeading>
              <span id="contact-heading">Contact info</span>
            </SectionHeading>
            <DetailList
              className="mt-4"
              items={[
                { label: "Email", value: lead.email },
                { label: "Phone", value: lead.phone },
                { label: "Company", value: lead.company },
                {
                  label: "Source",
                  value: leadSourceLabels[lead.source] ?? lead.source,
                },
                { label: "Asked for", value: intentLabels[lead.intent] },
                {
                  label: "Prefers",
                  value: lead.preferredContact
                    ? channelLabels[lead.preferredContact]
                    : null,
                },
                ...(campaign ? [{ label: "Campaign", value: campaign }] : []),
                {
                  label: "Service requested",
                  value: lead.serviceRequested,
                  wide: true,
                },
                ...(lead.message
                  ? [
                      {
                        label: "Message",
                        value: (
                          <span className="whitespace-pre-wrap">
                            {lead.message}
                          </span>
                        ),
                        wide: true,
                      },
                    ]
                  : []),
              ]}
            />
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <p className="eyebrow text-muted-foreground">Message</p>
              <StartConversationButtons
                leadId={lead.id}
                channels={[
                  ...(lead.phoneE164 || toE164(lead.phone)
                    ? (["whatsapp"] as const)
                    : []),
                  ...(lead.email ? (["email"] as const) : []),
                ]}
              />
            </div>
          </section>

          {bookings.length > 0 && (
            <section aria-labelledby="bookings-heading">
              <SectionHeading>
                <span id="bookings-heading">Bookings</span>
              </SectionHeading>
              <RecordList isEmpty={false} emptyText="">
                {bookings.map((booking) => (
                  <RecordRow
                    key={booking.id}
                    href={`/appointments/${booking.id}`}
                    title={formatDateTime(booking.startTime)}
                    meta={booking.serviceType}
                    trailing={
                      <GenericStatusBadge
                        status={booking.status}
                        labels={appointmentStatusLabels}
                        variants={appointmentStatusVariants}
                      />
                    }
                  />
                ))}
              </RecordList>
            </section>
          )}

          {attachments.length > 0 && (
            <section aria-labelledby="attachments-heading">
              <SectionHeading>
                <span id="attachments-heading">Attachments</span>
              </SectionHeading>
              <RecordList isEmpty={false} emptyText="">
                {attachments.map((file) => (
                  <li
                    key={file.id}
                    className="flex items-center justify-between gap-4 border-b border-hairline py-3 last:border-0"
                  >
                    <a
                      href={file.url}
                      target="_blank"
                      rel="noreferrer"
                      className="truncate font-medium text-link hover:underline"
                    >
                      {file.name}
                    </a>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                      {Math.max(1, Math.round(file.sizeBytes / 1024))} KB
                      {can.deleteLeads(viewer) && (
                        <MutationForm
                          action={deleteFile.bind(null, file.id)}
                          label="Delete"
                          successMessage="File deleted"
                          variant="ghost"
                        />
                      )}
                    </span>
                  </li>
                ))}
              </RecordList>
            </section>
          )}

          <section aria-labelledby="tasks-heading" className="space-y-3">
            <SectionHeading
              actions={
                <div className="flex flex-wrap gap-2">
                  <MutationForm
                    action={quickFollowUp.bind(
                      null,
                      { leadId: lead.id, name: lead.name },
                      1,
                    )}
                    label="Follow up tomorrow"
                    successMessage="Follow-up added for tomorrow"
                    variant="ghost"
                  />
                  <AddTaskDialog
                    defaultDue={addDaysToKey(todayKey(), 1)}
                    defaultTitle={`Call ${lead.name}`}
                    team={can.assignLeads(viewer) ? staff : undefined}
                    viewerId={viewer.id}
                    links={{ leadId: lead.id }}
                  />
                </div>
              }
            >
              <span id="tasks-heading">Tasks</span>
            </SectionHeading>
            <TaskList
              tasks={leadTasks}
              showAssignee
              showLinks={false}
              emptyText="No follow-ups planned."
            />
          </section>

          <section aria-labelledby="notes-heading" className="space-y-4">
            <SectionHeading>
              <span id="notes-heading">Notes</span>
            </SectionHeading>
            <NotesPanel
              notes={leadNotes}
              target={{ leadId: lead.id }}
              viewerId={viewer.id}
              viewerIsOwner={can.deleteLeads(viewer)}
            />
          </section>

          <section aria-labelledby="timeline-heading">
            <SectionHeading>
              <span id="timeline-heading">Activity timeline</span>
            </SectionHeading>
            <Timeline
              className="mt-4"
              entries={leadActivity.map((entry) => ({
                id: entry.id,
                title: describeActivity(entry),
                at: entry.createdAt,
              }))}
            />
          </section>
        </div>

        <aside className="col-span-12 space-y-4 lg:col-span-4">
          <Card size="sm">
            <CardHeader>
              <CardEyebrow>Status</CardEyebrow>
            </CardHeader>
            <CardContent>
              <StatusSelect
                leadId={lead.id}
                status={lead.status}
                lostReason={lead.lostReason}
              />
            </CardContent>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardEyebrow>Assigned to</CardEyebrow>
            </CardHeader>
            <CardContent className="space-y-2">
              {can.assignLeads(viewer) ? (
                <>
                  <AssignSelect
                    leadId={lead.id}
                    assignedTo={lead.assignedTo}
                    staff={staff}
                  />
                  {assignee && (
                    <p className="text-xs text-muted-foreground">
                      Currently: {assignee.name}
                    </p>
                  )}
                </>
              ) : lead.assignedTo ? (
                <p className="text-sm text-foreground">
                  {assignee?.name ?? "A team member"}
                </p>
              ) : (
                <MutationForm
                  action={claimLead.bind(null, lead.id)}
                  label="Claim this lead"
                  successMessage="Lead assigned to you"
                  variant="default"
                  className="w-full"
                />
              )}
            </CardContent>
          </Card>

          <Card size="sm" variant="arched">
            <CardHeader>
              <CardEyebrow>Customer</CardEyebrow>
            </CardHeader>
            <CardContent>
              {customer ? (
                <p className="text-sm text-muted-foreground">
                  Converted to customer{" "}
                  <Link
                    href={`/customers/${customer.id}`}
                    className="font-medium text-link hover:underline"
                  >
                    {customer.name}
                  </Link>
                  .
                </p>
              ) : (
                <form
                  action={convertToCustomer.bind(null, lead.id)}
                  className="space-y-3"
                >
                  {!lead.email && (
                    <FormField
                      id="email"
                      type="email"
                      label="Customer email"
                      hint="Needed for their account, quotes and invoices."
                      required
                    />
                  )}
                  <Button type="submit" className="w-full">
                    Convert to customer
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>

          {(duplicates.leads.length > 0 || duplicates.customers.length > 0) && (
            <Card size="sm" className="ring-warning/40">
              <CardHeader>
                <CardEyebrow>Possible duplicates</CardEyebrow>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p className="text-xs text-muted-foreground">
                  Same email or phone as:
                </p>
                <ul className="space-y-1">
                  {duplicates.customers.map((match) => (
                    <li key={match.id}>
                      <Link
                        href={`/customers/${match.id}`}
                        className="text-link hover:underline"
                      >
                        Customer · {match.name}
                      </Link>
                    </li>
                  ))}
                  {duplicates.leads.map((match) => (
                    <li key={match.id}>
                      <Link
                        href={`/leads/${match.id}`}
                        className="text-link hover:underline"
                      >
                        Lead · {match.name}
                      </Link>{" "}
                      <span className="text-xs text-muted-foreground">
                        ({leadStatusLabels[match.status] ?? match.status},{" "}
                        {formatDate(match.createdAt)})
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          <Card size="sm">
            <CardHeader>
              <CardEyebrow>AI assist</CardEyebrow>
            </CardHeader>
            <CardContent className="space-y-4">
              <AiSummarizeButton leadId={lead.id} />
              <AiDraftEmail leadId={lead.id} />
            </CardContent>
          </Card>

          {can.deleteLeads(viewer) && (
            <ConfirmDialog
              triggerLabel="Delete lead"
              title={`Delete ${lead.name}?`}
              description="The lead and its pipeline history are removed for good. Quotes stay, unlinked. To keep the record, mark it lost instead."
              confirmLabel="Delete lead"
              action={deleteLead.bind(null, lead.id)}
            />
          )}
        </aside>
      </div>
    </div>
  );
}
