import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm";
import { ReceiptIcon } from "lucide-react";
import Link from "next/link";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { InvoiceStatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { customers, invoices, payments } from "@/db/schema";
import { getBusinessSettings } from "@/lib/business";
import { requireStaff } from "@/lib/dal";
import { formatDate, formatMoney } from "@/lib/format";
import { can, invoiceScope } from "@/lib/permissions";
import {
  countSelect,
  enumParam,
  likePattern,
  paginate,
  parsePageParam,
  sortParam,
} from "@/lib/queries/pagination";
import { invoicePaid } from "@/lib/queries/payments";
import { todayKey } from "@/lib/time";

const PAGE_SIZE_OPTIONS = [10, 25, 50];

type InvoiceRow = {
  id: string;
  invoiceNumber: string;
  total: string;
  paid: string;
  currency: string;
  status: (typeof invoices.status.enumValues)[number];
  dueDate: string | null;
  createdAt: Date;
  customerName: string | null;
};

const SORT_COLUMNS = {
  invoiceNumber: invoices.invoiceNumber,
  total: invoices.total,
  dueDate: invoices.dueDate,
  createdAt: invoices.createdAt,
} as const;

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    q?: string;
    page?: string;
    pageSize?: string;
    sort?: string;
    dir?: string;
  }>;
}) {
  const user = await requireStaff();
  const { currency } = await getBusinessSettings();
  const params = await searchParams;
  const status = enumParam(params.status, invoices.status.enumValues);
  const q = params.q?.trim() ?? "";
  const like = q ? likePattern(q) : "";
  const page = parsePageParam(params.page);
  const pageSize = PAGE_SIZE_OPTIONS.includes(Number(params.pageSize))
    ? Number(params.pageSize)
    : PAGE_SIZE_OPTIONS[0];
  const todayStr = todayKey();

  const sortColumnId = sortParam(params.sort, SORT_COLUMNS, "createdAt");
  const sortDirection = params.dir === "asc" ? "asc" : "desc";
  const sortColumn = SORT_COLUMNS[sortColumnId as keyof typeof SORT_COLUMNS];
  const orderBy = sortDirection === "asc" ? asc(sortColumn) : desc(sortColumn);

  const conditions = [
    invoiceScope(user),
    status
      ? eq(
          invoices.status,
          status as (typeof invoices.status.enumValues)[number],
        )
      : undefined,
    like
      ? or(ilike(invoices.invoiceNumber, like), ilike(customers.name, like))
      : undefined,
  ].filter(Boolean);
  const where = conditions.length ? and(...conditions) : undefined;

  const [result, [{ total: revenueTotal }]] = await Promise.all([
    paginate<InvoiceRow>(
      db
        .select(countSelect)
        .from(invoices)
        .leftJoin(customers, eq(invoices.customerId, customers.id))
        .where(where),
      db
        .select({
          id: invoices.id,
          invoiceNumber: invoices.invoiceNumber,
          total: invoices.total,
          paid: invoicePaid,
          currency: invoices.currency,
          status: invoices.status,
          dueDate: invoices.dueDate,
          createdAt: invoices.createdAt,
          customerName: customers.name,
        })
        .from(invoices)
        .leftJoin(customers, eq(invoices.customerId, customers.id))
        .where(where)
        .orderBy(orderBy)
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      { page, pageSize },
    ),
    // Company revenue is owner-only; staff skip the query entirely.
    can.viewRevenue(user)
      ? db
          .select({
            total: sql<string>`coalesce(sum(${payments.amount}), 0)`,
          })
          .from(payments)
          .where(eq(payments.status, "captured"))
      : Promise.resolve([{ total: null }]),
  ]);

  const isOverdueHint = (invoice: InvoiceRow) =>
    invoice.status === "overdue" ||
    (invoice.status === "sent" &&
      !!invoice.dueDate &&
      invoice.dueDate < todayStr);

  const columns: DataTableColumn<InvoiceRow>[] = [
    {
      id: "invoiceNumber",
      header: "Invoice #",
      priority: "primary",
      sortable: true,
      cell: (invoice) => (
        <Link
          href={`/invoices/${invoice.id}`}
          className="font-medium text-foreground hover:text-link"
        >
          {invoice.invoiceNumber}
        </Link>
      ),
    },
    {
      id: "customer",
      header: "Customer",
      cell: (invoice) => (
        <span className="text-muted-foreground">
          {invoice.customerName ?? "—"}
        </span>
      ),
    },
    {
      id: "total",
      header: "Total",
      sortable: true,
      cell: (invoice) => (
        <span className="font-medium tabular text-foreground">
          {formatMoney(invoice.total, invoice.currency)}
        </span>
      ),
    },
    {
      id: "paid",
      header: "Paid",
      cell: (invoice) => (
        <span className="tabular text-muted-foreground">
          {Number(invoice.paid) > 0
            ? formatMoney(invoice.paid, invoice.currency)
            : "—"}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (invoice) => (
        <InvoiceStatusBadge
          status={invoice.status}
          total={invoice.total}
          paid={Number(invoice.paid)}
        />
      ),
    },
    {
      id: "dueDate",
      header: "Due date",
      sortable: true,
      cell: (invoice) => (
        <span className="tabular text-muted-foreground">
          {formatDate(invoice.dueDate)}
        </span>
      ),
    },
    {
      id: "createdAt",
      header: "Created",
      sortable: true,
      cell: (invoice) => (
        <span className="text-muted-foreground">
          {formatDate(invoice.createdAt)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="§ V — Receivables"
        title="Invoices"
        description="Issued, outstanding and settled — every payment accounted for."
        actions={
          can.manageInvoices(user) && (
            <Button
              nativeButton={false}
              render={<Link href="/invoices/new">New invoice</Link>}
            />
          )
        }
      />

      {revenueTotal !== null && (
        <StatCard
          className="sm:max-w-xs"
          arched
          index={1}
          label="Revenue · captured payments"
          value={formatMoney(revenueTotal, currency)}
        />
      )}

      <DataTable
        columns={columns}
        rows={result.rows}
        rowKey={(invoice) => invoice.id}
        pagination={result}
        basePath="/invoices"
        searchParams={params}
        sort={{ column: sortColumnId, direction: sortDirection }}
        rowClassName={(invoice) =>
          isOverdueHint(invoice) ? "bg-destructive/5" : undefined
        }
        toolbar={
          <DataTableToolbar
            searchKey="q"
            searchPlaceholder="Invoice #, customer"
            filters={[
              {
                key: "status",
                label: "Status",
                options: [
                  { label: "All", value: "" },
                  { label: "Draft", value: "draft" },
                  { label: "Sent", value: "sent" },
                  { label: "Paid", value: "paid" },
                  { label: "Overdue", value: "overdue" },
                  { label: "Void", value: "cancelled" },
                ],
              },
            ]}
            pageSizeOptions={PAGE_SIZE_OPTIONS}
          />
        }
        emptyState={
          <EmptyState
            icon={ReceiptIcon}
            title="No invoices found"
            description={
              q || status
                ? "Try different search or filters."
                : "Invoices will appear here once created."
            }
          />
        }
      />
    </div>
  );
}
