import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { sendLinkOnWhatsApp } from "@/actions/inbox";
import {
  deleteDraftInvoice,
  duplicateInvoice,
  markOverdue,
  refundPayment,
  remindNow,
  resendInvoice,
  sendInvoice,
  voidInvoice,
} from "@/actions/invoices";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { CopyButton } from "@/components/copy-button";
import { InvoiceDocument } from "@/components/document/invoice-document";
import { MutationForm } from "@/components/mutation-form";
import { PageHeader } from "@/components/page-header";
import { PrintButton } from "@/components/print-button";
import { ReasonDialog } from "@/components/reason-dialog";
import { SectionHeading } from "@/components/section-heading";
import {
  GenericStatusBadge,
  InvoiceStatusBadge,
} from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { db } from "@/db";
import { invoices } from "@/db/schema";
import { appUrl, getBusinessSettings, toIssuer } from "@/lib/business";
import { parseId, requireStaff } from "@/lib/dal";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { isPayableStatus } from "@/lib/invoice-state";
import { capturedTotal } from "@/lib/payments";
import { can, invoiceScope, scoped } from "@/lib/permissions";
import {
  invoiceStampWords,
  paymentMethodLabels,
  paymentStatusLabels,
  paymentStatusVariants,
} from "@/lib/status-maps";
import { todayKey } from "@/lib/time";
import { RecordPaymentForm } from "../_components/record-payment-form";

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireStaff();
  const settings = await getBusinessSettings();
  const id = parseId((await params).id);

  const invoice = await db.query.invoices.findFirst({
    where: scoped(eq(invoices.id, id), invoiceScope(user)),
    with: {
      customer: true,
      items: true,
      quote: true,
      payments: { with: { recorder: { columns: { name: true } } } },
    },
  });
  if (!invoice) notFound();

  const { currency } = invoice;
  const isOwner = can.manageInvoices(user);
  const payable = isPayableStatus(invoice.status);

  const isOverdueHint =
    invoice.status === "overdue" ||
    (invoice.status === "sent" &&
      !!invoice.dueDate &&
      invoice.dueDate < todayKey());

  const paid = capturedTotal(invoice.payments);
  const balance = Math.max(0, Number(invoice.total) - paid);
  // Checkout opens a `created` row per order; open and superseded ones aren't payments.
  const paymentHistory = invoice.payments
    .filter(
      (payment) =>
        payment.status !== "created" && payment.status !== "cancelled",
    )
    .sort(
      (a, b) =>
        (a.paidAt ?? a.createdAt).getTime() -
        (b.paidAt ?? b.createdAt).getTime(),
    );

  const statusBadge = (
    <InvoiceStatusBadge
      status={invoice.status}
      total={invoice.total}
      paid={paid}
    />
  );

  let description: ReactNode;
  if (invoice.status === "cancelled") {
    description = invoice.voidReason
      ? `Voided: ${invoice.voidReason}`
      : "This invoice was voided.";
  } else if (isOverdueHint && invoice.status !== "overdue") {
    description = (
      <span className="text-destructive">
        Past due date — consider marking this invoice overdue.
      </span>
    );
  } else if (payable && invoice.reminderCount > 0) {
    description = `${invoice.reminderCount} reminder${invoice.reminderCount === 1 ? "" : "s"} sent, last on ${formatDate(invoice.lastReminderAt)}.`;
  }

  return (
    <div className="space-y-10">
      <PageHeader
        className="print:hidden"
        back={{ href: "/invoices", label: "Back to invoices" }}
        eyebrow="Invoice"
        title={invoice.invoiceNumber}
        meta={statusBadge}
        description={description}
        actions={
          <>
            <PrintButton />
            {invoice.status !== "draft" && invoice.status !== "cancelled" && (
              <CopyButton
                value={appUrl(`/site/i/${invoice.publicToken}`)}
                label="Pay link"
              />
            )}
            {invoice.status === "draft" && isOwner && (
              <>
                <Button
                  variant="outline"
                  nativeButton={false}
                  render={<Link href={`/invoices/${invoice.id}/edit`} />}
                >
                  Edit
                </Button>
                <MutationForm
                  action={sendInvoice.bind(null, invoice.id)}
                  label="Send invoice"
                  successMessage="Invoice sent"
                  variant="default"
                  size="default"
                />
              </>
            )}
            {payable && can.recordPayments(user) && balance > 0 && (
              <RecordPaymentForm
                invoiceId={invoice.id}
                defaultAmount={balance.toFixed(2)}
                today={todayKey()}
              />
            )}
          </>
        }
      />

      {isOwner && (
        <div
          role="toolbar"
          aria-label="Invoice actions"
          className="-mt-4 flex flex-wrap items-center gap-2 print:hidden"
        >
          {payable && (
            <>
              <MutationForm
                action={remindNow.bind(null, invoice.id)}
                label="Send reminder"
                successMessage="Reminder sent"
              />
              <MutationForm
                action={resendInvoice.bind(null, invoice.id)}
                label="Resend invoice"
                successMessage="Invoice re-sent"
              />
              <MutationForm
                action={sendLinkOnWhatsApp.bind(null, "invoice", invoice.id)}
                label="Send on WhatsApp"
                successMessage="Pay link sent on WhatsApp"
              />
            </>
          )}
          {invoice.status === "sent" && (
            <MutationForm
              action={markOverdue.bind(null, invoice.id)}
              label="Mark overdue"
              successMessage="Invoice marked overdue"
            />
          )}
          <form action={duplicateInvoice.bind(null, invoice.id)}>
            <Button type="submit" variant="outline" size="sm">
              Duplicate
            </Button>
          </form>
          {payable && paid === 0 && (
            <ReasonDialog
              triggerLabel="Void"
              title={`Void ${invoice.invoiceNumber}?`}
              description="The customer can no longer pay it, and it drops out of receivables. The number stays used."
              reasonLabel="Reason"
              reasonRequired
              confirmLabel="Void invoice"
              successMessage="Invoice voided"
              hiddenFields={{ invoiceId: invoice.id }}
              action={voidInvoice}
            />
          )}
          {invoice.status === "draft" && (
            <ConfirmDialog
              triggerLabel="Delete draft"
              title={`Delete ${invoice.invoiceNumber}?`}
              description="The draft and its line items are removed. This can't be undone."
              confirmLabel="Delete draft"
              triggerClassName="text-destructive"
              action={deleteDraftInvoice.bind(null, invoice.id)}
            />
          )}
        </div>
      )}

      <InvoiceDocument
        tone={isOverdueHint ? "alert" : "default"}
        status={statusBadge}
        issuer={toIssuer(settings)}
        aside={
          invoice.quote ? (
            <>
              Converted from quote{" "}
              <Link
                href={`/quotes/${invoice.quote.id}`}
                className="text-link hover:underline"
              >
                {invoice.quote.quoteNumber}
              </Link>
            </>
          ) : undefined
        }
        doc={{
          currency,
          kind: "invoice",
          number: invoice.invoiceNumber,
          customerId: invoice.customerId,
          customer: invoice.customer,
          createdAt: invoice.createdAt,
          dateLimit: invoice.dueDate,
          items: invoice.items,
          subtotal: invoice.subtotal,
          tax: invoice.tax,
          total: invoice.total,
          paid: invoice.status === "draft" ? undefined : paid,
          notes: invoice.notes,
          stamp: invoiceStampWords[invoice.status] ?? "Issued",
        }}
      />

      <section
        aria-labelledby="payments-heading"
        className="space-y-4 print:hidden"
      >
        <SectionHeading>
          <span id="payments-heading">Payment history</span>
        </SectionHeading>
        {paymentHistory.length === 0 ? (
          <p className="text-sm text-muted-foreground">No payments yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Paid on</TableHead>
                <TableHead align="end">Amount</TableHead>
                <TableHead>Method</TableHead>
                <TableHead>Reference</TableHead>
                <TableHead>Status</TableHead>
                {isOwner && <TableHead className="sr-only">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {paymentHistory.map((payment) => (
                <TableRow key={payment.id}>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {/* Offline payments carry a date, not a time. */}
                    {payment.method === "razorpay"
                      ? formatDateTime(payment.paidAt ?? payment.createdAt)
                      : formatDate(payment.paidAt)}
                  </TableCell>
                  <TableCell align="end" className="font-medium tabular">
                    {formatMoney(payment.amount, currency)}
                  </TableCell>
                  <TableCell>
                    <span className="block">
                      {paymentMethodLabels[payment.method] ?? payment.method}
                    </span>
                    {payment.recorder && (
                      <span className="block text-xs text-muted-foreground">
                        Recorded by {payment.recorder.name}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="max-w-56 text-xs text-muted-foreground">
                    <span className="block truncate font-mono">
                      {payment.reference ?? payment.razorpayPaymentId ?? "—"}
                    </span>
                    {payment.notes && (
                      <span className="block truncate">{payment.notes}</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <GenericStatusBadge
                      status={payment.status}
                      labels={paymentStatusLabels}
                      variants={paymentStatusVariants}
                    />
                  </TableCell>
                  {isOwner && (
                    <TableCell align="end">
                      {payment.status === "captured" && (
                        <ReasonDialog
                          triggerLabel="Refund"
                          triggerVariant="ghost"
                          title={`Refund ${formatMoney(payment.amount, currency)}?`}
                          description={
                            payment.method === "razorpay"
                              ? "The full amount goes back to the customer through Razorpay. The invoice reopens if it's no longer covered."
                              : "Mark this payment as refunded once you've returned the money. The invoice reopens if it's no longer covered."
                          }
                          reasonLabel="Reason (optional)"
                          confirmLabel="Refund payment"
                          successMessage="Payment refunded"
                          hiddenFields={{ paymentId: payment.id }}
                          action={refundPayment}
                        />
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
