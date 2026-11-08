import { and, desc, eq, ne } from "drizzle-orm";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { InvoiceStatusBadge } from "@/components/status-badge";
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
import { getPortalCustomer } from "@/lib/customer-profile";
import { formatDate, formatMoney } from "@/lib/format";
import { isPayableStatus } from "@/lib/invoice-state";
import { invoicePaid } from "@/lib/queries/payments";
import { todayKey } from "@/lib/time";

export default async function CustomerInvoicesPage() {
  const { customer } = await getPortalCustomer();

  const rows = customer
    ? await db
        .select({
          id: invoices.id,
          invoiceNumber: invoices.invoiceNumber,
          total: invoices.total,
          paid: invoicePaid,
          currency: invoices.currency,
          status: invoices.status,
          dueDate: invoices.dueDate,
        })
        .from(invoices)
        .where(
          and(
            eq(invoices.customerId, customer.id),
            ne(invoices.status, "draft"),
          ),
        )
        .orderBy(desc(invoices.createdAt))
    : [];

  const today = todayKey();
  const withBalance = rows.map((row) => {
    const balance = isPayableStatus(row.status)
      ? Math.max(0, Number(row.total) - Number(row.paid))
      : 0;
    return { ...row, balance };
  });
  const open = withBalance.filter((row) => row.balance > 0);
  // One business, one currency in practice: label the sum with the first open invoice's.
  const outstanding = open.reduce((sum, row) => sum + row.balance, 0);
  const pastDue = open.filter(
    (row) => row.status === "overdue" || (row.dueDate && row.dueDate < today),
  );

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Client portal"
        title="Invoices"
        description="Open an invoice to view the full document or pay securely online."
      />

      {open.length > 0 && (
        <StatCard
          className="sm:max-w-sm"
          arched
          label="Outstanding"
          value={formatMoney(outstanding, open[0].currency)}
          hint={
            pastDue.length > 0 ? (
              <span className="text-destructive">
                {pastDue.length} invoice{pastDue.length === 1 ? " is" : "s are"}{" "}
                past due
              </span>
            ) : (
              `${open.length} invoice${open.length === 1 ? "" : "s"} to pay`
            )
          }
        />
      )}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Invoice №</TableHead>
            <TableHead align="end">Total</TableHead>
            <TableHead align="end">Paid</TableHead>
            <TableHead align="end">Balance</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Due date</TableHead>
            <TableHead className="sr-only">Pay</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {withBalance.map((invoice) => (
            <TableRow key={invoice.id}>
              <TableCell>
                <Link
                  href={`/customer-portal/invoices/${invoice.id}`}
                  className="font-medium text-foreground hover:text-link"
                >
                  {invoice.invoiceNumber}
                </Link>
              </TableCell>
              <TableCell align="end" className="tabular">
                {formatMoney(invoice.total, invoice.currency)}
              </TableCell>
              <TableCell align="end" className="tabular text-muted-foreground">
                {Number(invoice.paid) > 0
                  ? formatMoney(invoice.paid, invoice.currency)
                  : "—"}
              </TableCell>
              <TableCell align="end" className="font-medium tabular">
                {invoice.balance > 0
                  ? formatMoney(invoice.balance, invoice.currency)
                  : "—"}
              </TableCell>
              <TableCell>
                <InvoiceStatusBadge
                  status={invoice.status}
                  total={invoice.total}
                  paid={Number(invoice.paid)}
                />
              </TableCell>
              <TableCell className="whitespace-nowrap text-muted-foreground">
                {formatDate(invoice.dueDate)}
              </TableCell>
              <TableCell align="end">
                {invoice.balance > 0 && (
                  <Button
                    size="sm"
                    nativeButton={false}
                    render={
                      <Link href={`/customer-portal/invoices/${invoice.id}`} />
                    }
                  >
                    Pay
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
          {rows.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={7}
                className="py-8 text-center text-muted-foreground"
              >
                No invoices yet.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
