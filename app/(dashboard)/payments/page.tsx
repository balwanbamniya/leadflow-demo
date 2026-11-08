import { desc } from "drizzle-orm";
import { DownloadIcon, WalletIcon } from "lucide-react";
import Link from "next/link";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { GenericStatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { getBusinessSettings } from "@/lib/business";
import { requireOwner } from "@/lib/dal";
import { formatDate, formatMoney } from "@/lib/format";
import { paginate, parsePageParam } from "@/lib/queries/pagination";
import {
  getReceivables,
  type PaymentFilterParams,
  paymentCountQuery,
  paymentDate,
  paymentFilters,
  paymentRowsQuery,
} from "@/lib/queries/payments";
import {
  paymentMethodLabels,
  paymentStatusLabels,
  paymentStatusVariants,
} from "@/lib/status-maps";

const PAGE_SIZE_OPTIONS = [25, 50, 100];

type PaymentRow = Awaited<ReturnType<typeof paymentRowsQuery>>[number];

const optionsFrom = (labels: Record<string, string>, skip: string[] = []) => [
  { label: "All", value: "" },
  ...Object.entries(labels)
    .filter(([value]) => !skip.includes(value))
    .map(([value, label]) => ({ label, value })),
];

/** Every payment in and out, with receivables KPIs and a CSV export for the accountant. */
export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<
    PaymentFilterParams & { page?: string; pageSize?: string }
  >;
}) {
  await requireOwner();
  const params = await searchParams;
  const { currency } = await getBusinessSettings();
  const page = parsePageParam(params.page);
  const pageSize = PAGE_SIZE_OPTIONS.includes(Number(params.pageSize))
    ? Number(params.pageSize)
    : PAGE_SIZE_OPTIONS[0];
  const { where, active } = paymentFilters(params);

  const [result, receivables] = await Promise.all([
    paginate<PaymentRow>(
      paymentCountQuery(where),
      paymentRowsQuery()
        .where(where)
        .orderBy(desc(paymentDate))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      { page, pageSize },
    ),
    getReceivables(),
  ]);

  const exportParams = new URLSearchParams(
    Object.entries(active).filter(([, value]) => value) as [string, string][],
  );
  const filtered = Object.values(active).some(Boolean);

  const columns: DataTableColumn<PaymentRow>[] = [
    {
      id: "paidAt",
      header: "Date",
      cell: (row) => (
        <span className="whitespace-nowrap tabular text-muted-foreground">
          {formatDate(row.paidAt)}
        </span>
      ),
    },
    {
      id: "invoice",
      header: "Invoice",
      priority: "primary",
      cell: (row) => (
        <Link
          href={`/invoices/${row.invoiceId}`}
          className="font-medium text-foreground hover:text-link"
        >
          {row.invoiceNumber}
        </Link>
      ),
    },
    {
      id: "customer",
      header: "Customer",
      cell: (row) => (
        <span className="text-muted-foreground">{row.customerName ?? "—"}</span>
      ),
    },
    {
      id: "method",
      header: "Method",
      cell: (row) => (
        <span>
          {paymentMethodLabels[row.method] ?? row.method}
          {row.recordedByName && (
            <span className="block text-xs text-muted-foreground">
              by {row.recordedByName}
            </span>
          )}
        </span>
      ),
    },
    {
      id: "reference",
      header: "Reference",
      cell: (row) => (
        <span className="block max-w-48 truncate font-mono text-xs text-muted-foreground">
          {row.reference ?? row.razorpayPaymentId ?? "—"}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => (
        <GenericStatusBadge
          status={row.status}
          labels={paymentStatusLabels}
          variants={paymentStatusVariants}
        />
      ),
    },
    {
      id: "amount",
      header: "Amount",
      cell: (row) => (
        <span className="font-medium tabular text-foreground">
          {formatMoney(row.amount, row.currency)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="§ V — Receivables"
        title="Payments"
        description="Money in, refunds out, and what's still owed."
        actions={
          <Button
            variant="outline"
            nativeButton={false}
            render={
              // biome-ignore lint/a11y/useAnchorContent: Button renders its children (icon + label) into this anchor
              <a href={`/api/payments/export?${exportParams.toString()}`} />
            }
          >
            <DownloadIcon aria-hidden="true" />
            Export CSV
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          index={1}
          arched
          label="Collected this month"
          value={formatMoney(receivables.collectedThisMonth, currency)}
          hint="Net of refunds"
        />
        <StatCard
          index={2}
          label="Outstanding"
          value={formatMoney(receivables.outstanding, currency)}
          hint={`${receivables.openCount} open invoice${receivables.openCount === 1 ? "" : "s"}`}
        />
        <StatCard
          index={3}
          label="Overdue"
          value={formatMoney(receivables.overdue, currency)}
          hint={
            receivables.overdueCount > 0 ? (
              <Link
                href="/invoices?status=overdue"
                className="text-destructive hover:underline"
              >
                {receivables.overdueCount} past due — view
              </Link>
            ) : (
              "Nothing past due"
            )
          }
        />
        <StatCard
          index={4}
          label="Avg. days to pay"
          value={
            receivables.avgDaysToPay === null
              ? "—"
              : receivables.avgDaysToPay.toFixed(1)
          }
          hint="From sending to paid in full"
        />
      </div>

      <DataTable
        columns={columns}
        rows={result.rows}
        rowKey={(row) => row.id}
        pagination={result}
        basePath="/payments"
        searchParams={params}
        rowClassName={(row) =>
          row.status === "refunded" ? "text-muted-foreground" : undefined
        }
        toolbar={
          <DataTableToolbar
            searchKey="q"
            searchPlaceholder="Invoice #, customer, reference"
            filters={[
              {
                key: "status",
                label: "Status",
                options: optionsFrom(paymentStatusLabels, [
                  "created",
                  "cancelled",
                ]),
              },
              {
                key: "method",
                label: "Method",
                options: optionsFrom(paymentMethodLabels),
              },
            ]}
            dateRange={{ fromKey: "from", toKey: "to" }}
            pageSizeOptions={PAGE_SIZE_OPTIONS}
          />
        }
        emptyState={
          <EmptyState
            icon={WalletIcon}
            title="No payments found"
            description={
              filtered
                ? "Try different search or filters."
                : "Online and recorded payments will appear here."
            }
          />
        }
      />
    </div>
  );
}
