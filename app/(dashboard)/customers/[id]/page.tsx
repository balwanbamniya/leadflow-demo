import { desc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { setCustomerArchived } from "@/actions/customers";
import { deleteFile } from "@/actions/files";
import { sendLinkOnWhatsApp } from "@/actions/inbox";
import { quickFollowUp } from "@/actions/tasks";
import { ExecutiveAvatar } from "@/components/brand/executive-avatar";
import { DetailList } from "@/components/detail-list";
import { ChannelIcon } from "@/components/inbox/channel-icon";
import { StartConversationButtons } from "@/components/inbox/start-conversation-buttons";
import { MutationForm } from "@/components/mutation-form";
import { NotesPanel } from "@/components/notes-panel";
import { PageHeader } from "@/components/page-header";
import { RecordList, RecordRow } from "@/components/record-row";
import { GenericStatusBadge } from "@/components/status-badge";
import { AddTaskDialog } from "@/components/tasks/add-task-dialog";
import { TaskList } from "@/components/tasks/task-list";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { db } from "@/db";
import {
  appointments,
  conversations,
  files,
  invoices,
  notes,
  quotes,
  user,
} from "@/db/schema";
import { getBusinessSettings } from "@/lib/business";
import { parseId, requireStaff } from "@/lib/dal";
import { formatDate, formatMoney } from "@/lib/format";
import { can, findScopedCustomer } from "@/lib/permissions";
import { toE164 } from "@/lib/phone";
import { tasksFor } from "@/lib/queries/tasks";
import {
  appointmentStatusLabels,
  appointmentStatusVariants,
  conversationChannelLabels,
  invoiceStatusLabels,
  invoiceStatusVariants,
  quoteStatusLabels,
  quoteStatusVariants,
} from "@/lib/status-maps";
import { addDaysToKey, businessTimeZone, todayKey } from "@/lib/time";
import { EditCustomerDialog } from "../_components/edit-customer-dialog";
import { FileUploadForm } from "../_components/file-upload-form";

const dateTimeFormat = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: businessTimeZone,
});

const timeFormat = new Intl.DateTimeFormat("en-IN", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: businessTimeZone,
});

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const viewer = await requireStaff();
  const { currency } = await getBusinessSettings();
  const id = parseId((await params).id);

  const customer = await findScopedCustomer(viewer, id);
  if (!customer) notFound();

  const [
    manager,
    customerAppointments,
    customerQuotes,
    customerInvoices,
    customerConversations,
    customerFiles,
    customerNotes,
    customerTasks,
  ] = await Promise.all([
    customer.managedBy
      ? db.query.user.findFirst({ where: eq(user.id, customer.managedBy) })
      : Promise.resolve(undefined),
    db
      .select()
      .from(appointments)
      .where(eq(appointments.customerId, id))
      .orderBy(desc(appointments.startTime)),
    db
      .select()
      .from(quotes)
      .where(eq(quotes.customerId, id))
      .orderBy(desc(quotes.createdAt)),
    db
      .select()
      .from(invoices)
      .where(eq(invoices.customerId, id))
      .orderBy(desc(invoices.createdAt)),
    db.query.conversations.findMany({
      where: eq(conversations.customerId, id),
      orderBy: desc(conversations.lastMessageAt),
    }),
    db
      .select()
      .from(files)
      .where(eq(files.customerId, id))
      .orderBy(desc(files.createdAt)),
    db.query.notes.findMany({
      where: eq(notes.customerId, id),
      orderBy: desc(notes.createdAt),
      with: { author: { columns: { name: true } } },
    }),
    tasksFor(viewer, { customerId: id }),
  ]);

  return (
    <div className="space-y-10">
      <PageHeader
        back={{ href: "/customers", label: "Back to customers" }}
        eyebrow={customer.company ?? "Customer"}
        title={customer.name}
        meta={
          <>
            {customer.archivedAt && <Badge variant="neutral">Archived</Badge>}
            {customer.userId && <Badge variant="ice">Linked account</Badge>}
          </>
        }
        actions={
          <>
            <EditCustomerDialog customer={customer} />
            {can.archiveCustomers(viewer) && (
              <MutationForm
                action={setCustomerArchived.bind(
                  null,
                  customer.id,
                  !customer.archivedAt,
                )}
                label={customer.archivedAt ? "Restore" : "Archive"}
                successMessage={
                  customer.archivedAt
                    ? "Customer restored"
                    : "Customer archived"
                }
                size="default"
              />
            )}
          </>
        }
      />

      <div className="grid-swiss items-start">
        <div className="col-span-12 lg:col-span-8">
          <Tabs defaultValue="appointments">
            <TabsList
              variant="line"
              className="w-full justify-start border-b border-hairline"
            >
              <TabsTrigger value="appointments">Appointments</TabsTrigger>
              <TabsTrigger value="quotes">Quotes</TabsTrigger>
              <TabsTrigger value="invoices">Invoices</TabsTrigger>
              <TabsTrigger value="messages">Messages</TabsTrigger>
              <TabsTrigger value="files">Files</TabsTrigger>
              <TabsTrigger value="notes">Notes &amp; tasks</TabsTrigger>
            </TabsList>

            <TabsContent value="appointments" className="pt-2">
              <RecordList
                isEmpty={customerAppointments.length === 0}
                emptyText="No appointments yet."
              >
                {customerAppointments.map((appointment) => (
                  <RecordRow
                    key={appointment.id}
                    href={`/appointments/${appointment.id}`}
                    title={appointment.title}
                    meta={`${dateTimeFormat.format(appointment.startTime)} – ${timeFormat.format(appointment.endTime)}`}
                    trailing={
                      <GenericStatusBadge
                        status={appointment.status}
                        labels={appointmentStatusLabels}
                        variants={appointmentStatusVariants}
                      />
                    }
                  />
                ))}
              </RecordList>
            </TabsContent>

            <TabsContent value="quotes" className="pt-2">
              <RecordList
                isEmpty={customerQuotes.length === 0}
                emptyText="No quotes yet."
              >
                {customerQuotes.map((quote) => (
                  <RecordRow
                    key={quote.id}
                    href={`/quotes/${quote.id}`}
                    title={quote.quoteNumber}
                    meta={`${formatMoney(quote.total, currency)}${quote.validUntil ? ` · Valid until ${formatDate(quote.validUntil)}` : ""}`}
                    trailing={
                      <GenericStatusBadge
                        status={quote.status}
                        labels={quoteStatusLabels}
                        variants={quoteStatusVariants}
                      />
                    }
                  />
                ))}
              </RecordList>
            </TabsContent>

            <TabsContent value="invoices" className="pt-2">
              <RecordList
                isEmpty={customerInvoices.length === 0}
                emptyText="No invoices yet."
              >
                {customerInvoices.map((invoice) => (
                  <RecordRow
                    key={invoice.id}
                    href={`/invoices/${invoice.id}`}
                    title={invoice.invoiceNumber}
                    meta={`${formatMoney(invoice.total, currency)}${invoice.dueDate ? ` · Due ${formatDate(invoice.dueDate)}` : ""}`}
                    trailing={
                      <GenericStatusBadge
                        status={invoice.status}
                        labels={invoiceStatusLabels}
                        variants={invoiceStatusVariants}
                      />
                    }
                  />
                ))}
              </RecordList>
            </TabsContent>

            <TabsContent value="messages" className="space-y-6 pt-4">
              <RecordList
                isEmpty={customerConversations.length === 0}
                emptyText="No conversations yet."
              >
                {customerConversations.map((conversation) => (
                  <RecordRow
                    key={conversation.id}
                    href={`/inbox/${conversation.id}`}
                    title={
                      <span className="inline-flex items-center gap-2">
                        <ChannelIcon channel={conversation.channel} />
                        {conversationChannelLabels[conversation.channel]}
                      </span>
                    }
                    meta={`${dateTimeFormat.format(conversation.lastMessageAt)} · ${conversation.lastMessagePreview ?? "No messages yet"}`}
                    trailing={
                      conversation.unreadCount > 0 ? (
                        <Badge variant="cobalt">
                          {conversation.unreadCount} new
                        </Badge>
                      ) : undefined
                    }
                  />
                ))}
              </RecordList>
              <div className="space-y-2">
                <p className="eyebrow text-muted-foreground">
                  Start a conversation
                </p>
                {(customer.phoneE164 || toE164(customer.phone)) && (
                  <MutationForm
                    action={sendLinkOnWhatsApp.bind(
                      null,
                      "booking",
                      customer.id,
                    )}
                    label="Send booking link on WhatsApp"
                    successMessage="Booking link sent"
                    className="mb-2"
                  />
                )}
                <StartConversationButtons
                  customerId={customer.id}
                  channels={[
                    ...(customer.phoneE164 || toE164(customer.phone)
                      ? (["whatsapp"] as const)
                      : []),
                    "email" as const,
                    ...(customer.userId ? (["portal"] as const) : []),
                  ]}
                />
              </div>
            </TabsContent>

            <TabsContent value="files" className="space-y-4 pt-4">
              <FileUploadForm customerId={customer.id} />
              <RecordList
                isEmpty={customerFiles.length === 0}
                emptyText="No files yet."
              >
                {customerFiles.map((file) => (
                  <li
                    key={file.id}
                    className="flex items-center justify-between gap-4 border-b border-hairline py-3 last:border-0"
                  >
                    <div className="min-w-0">
                      <a
                        href={file.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block truncate font-medium text-foreground hover:text-link"
                      >
                        {file.name}
                      </a>
                      <p className="text-xs tabular text-muted-foreground">
                        {formatBytes(file.sizeBytes)} · {file.mimeType}
                      </p>
                    </div>
                    {(can.archiveCustomers(viewer) ||
                      file.uploadedBy === viewer.id) && (
                      <MutationForm
                        action={deleteFile.bind(null, file.id)}
                        label="Delete"
                        successMessage="File deleted"
                        variant="ghost"
                      />
                    )}
                  </li>
                ))}
              </RecordList>
            </TabsContent>

            <TabsContent value="notes" className="space-y-8 pt-4">
              <section className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="eyebrow text-muted-foreground">Tasks</p>
                  <div className="flex flex-wrap gap-2">
                    <MutationForm
                      action={quickFollowUp.bind(
                        null,
                        { customerId: customer.id, name: customer.name },
                        1,
                      )}
                      label="Follow up tomorrow"
                      successMessage="Follow-up added for tomorrow"
                      variant="ghost"
                    />
                    <AddTaskDialog
                      defaultDue={addDaysToKey(todayKey(), 1)}
                      viewerId={viewer.id}
                      links={{ customerId: customer.id }}
                    />
                  </div>
                </div>
                <TaskList
                  tasks={customerTasks}
                  showAssignee
                  showLinks={false}
                  emptyText="No follow-ups planned."
                />
              </section>
              <section className="space-y-2">
                <p className="eyebrow text-muted-foreground">Notes</p>
                <NotesPanel
                  notes={customerNotes}
                  target={{ customerId: customer.id }}
                  viewerId={viewer.id}
                  viewerIsOwner={can.archiveCustomers(viewer)}
                />
              </section>
            </TabsContent>
          </Tabs>
        </div>

        <Card variant="arched" className="col-span-12 lg:col-span-4">
          <CardHeader className="items-center justify-items-center text-center">
            <ExecutiveAvatar name={customer.name} size="lg" />
            <CardTitle className="mt-2 text-lg">{customer.name}</CardTitle>
          </CardHeader>
          <CardContent>
            <DetailList
              className="sm:grid-cols-1"
              items={[
                { label: "Email", value: customer.email },
                { label: "Phone", value: customer.phone },
                { label: "Company", value: customer.company },
                { label: "Address", value: customer.address },
                ...(customer.notes
                  ? [
                      {
                        label: "Notes",
                        value: (
                          <span className="whitespace-pre-wrap">
                            {customer.notes}
                          </span>
                        ),
                      },
                    ]
                  : []),
                { label: "Managed by", value: manager?.name },
              ]}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
