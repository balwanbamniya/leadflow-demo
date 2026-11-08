import { and, asc, desc, eq, ilike, isNotNull, or } from "drizzle-orm";
import { FileTextIcon } from "lucide-react";
import Link from "next/link";
import { convertQuoteToInvoice } from "@/actions/quotes";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { EmptyState } from "@/components/empty-state";
import { MutationForm } from "@/components/mutation-form";
import { PageHeader } from "@/components/page-header";
import { GenericStatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { customers, invoices, quotes } from "@/db/schema";
import { getBusinessSettings } from "@/lib/business";
import { requireStaff } from "@/lib/dal";
import { formatDate, formatMoney } from "@/lib/format";
import { can, invoiceScope, quoteScope, scoped } from "@/lib/permissions";
import {
  countSelect,
  enumParam,
  likePattern,
  paginate,
  parsePageParam,
  sortParam,
} from "@/lib/queries/pagination";
import { quoteStatusLabels, quoteStatusVariants } from "@/lib/status-maps";

const PAGE_SIZE_OPTIONS = [10, 25, 50];

type QuoteRow = {
  id: string;
  quoteNumber: string;
  total: string;
  status: (typeof quotes.status.enumValues)[number];
  createdAt: Date;
  customerName: string | null;
};

const SORT_COLUMNS = {
  quoteNumber: quotes.quoteNumber,
  total: quotes.total,
  createdAt: quotes.createdAt,
} as const;

export default async function QuotesPage({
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
  const status = enumParam(params.status, quotes.status.enumValues);
  const q = params.q?.trim() ?? "";
  const like = q ? likePattern(q) : "";
  const page = parsePageParam(params.page);
  const pageSize = PAGE_SIZE_OPTIONS.includes(Number(params.pageSize))
    ? Number(params.pageSize)
    : PAGE_SIZE_OPTIONS[0];

  const sortColumnId = sortParam(params.sort, SORT_COLUMNS, "createdAt");
  const sortDirection = params.dir === "asc" ? "asc" : "desc";
  const sortColumn = SORT_COLUMNS[sortColumnId as keyof typeof SORT_COLUMNS];
  const orderBy = sortDirection === "asc" ? asc(sortColumn) : desc(sortColumn);

  const conditions = [
    quoteScope(user),
    status
      ? eq(quotes.status, status as (typeof quotes.status.enumValues)[number])
      : undefined,
    like
      ? or(ilike(quotes.quoteNumber, like), ilike(customers.name, like))
      : undefined,
  ].filter(Boolean);
  const combinedWhere = conditions.length ? and(...conditions) : undefined;

  const [result, invoicedQuoteIds] = await Promise.all([
    paginate<QuoteRow>(
      db
        .select(countSelect)
        .from(quotes)
        .leftJoin(customers, eq(quotes.customerId, customers.id))
        .where(combinedWhere),
      db
        .select({
          id: quotes.id,
          quoteNumber: quotes.quoteNumber,
          total: quotes.total,
          status: quotes.status,
          createdAt: quotes.createdAt,
          customerName: customers.name,
        })
        .from(quotes)
        .leftJoin(customers, eq(quotes.customerId, customers.id))
        .where(combinedWhere)
        .orderBy(orderBy)
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      { page, pageSize },
    ),
    db
      .select({ quoteId: invoices.quoteId })
      .from(invoices)
      .where(scoped(isNotNull(invoices.quoteId), invoiceScope(user))),
  ]);

  const invoicedSet = new Set(
    invoicedQuoteIds.map((row) => row.quoteId).filter(Boolean),
  );

  const columns: DataTableColumn<QuoteRow>[] = [
    {
      id: "quoteNumber",
      header: "Quote #",
      priority: "primary",
      sortable: true,
      cell: (quote) => (
        <Link
          href={`/quotes/${quote.id}`}
          className="font-medium text-foreground hover:text-link"
        >
          {quote.quoteNumber}
        </Link>
      ),
    },
    {
      id: "customer",
      header: "Customer",
      cell: (quote) => (
        <span className="text-muted-foreground">
          {quote.customerName ?? "—"}
        </span>
      ),
    },
    {
      id: "total",
      header: "Total",
      sortable: true,
      cell: (quote) => (
        <span className="font-medium tabular text-foreground">
          {formatMoney(quote.total, currency)}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (quote) => (
        <GenericStatusBadge
          status={quote.status}
          labels={quoteStatusLabels}
          variants={quoteStatusVariants}
        />
      ),
    },
    {
      id: "createdAt",
      header: "Created",
      sortable: true,
      cell: (quote) => (
        <span className="text-muted-foreground">
          {formatDate(quote.createdAt)}
        </span>
      ),
    },
    {
      id: "actions",
      header: "",
      cell: (quote) =>
        quote.status === "accepted" &&
        !invoicedSet.has(quote.id) &&
        can.manageInvoices(user) ? (
          <MutationForm
            action={convertQuoteToInvoice.bind(null, quote.id)}
            label="Create invoice"
            successMessage="Invoice created"
            size="xs"
          />
        ) : null,
    },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="§ IV — Proposals"
        title="Quotes"
        description="Priced proposals, from draft to accepted and invoiced."
        actions={
          <Button
            nativeButton={false}
            render={<Link href="/quotes/new">New quote</Link>}
          />
        }
      />

      <DataTable
        columns={columns}
        rows={result.rows}
        rowKey={(quote) => quote.id}
        pagination={result}
        basePath="/quotes"
        searchParams={params}
        sort={{ column: sortColumnId, direction: sortDirection }}
        toolbar={
          <DataTableToolbar
            searchKey="q"
            searchPlaceholder="Quote #, customer"
            filters={[
              {
                key: "status",
                label: "Status",
                options: [
                  { label: "All", value: "" },
                  { label: "Draft", value: "draft" },
                  { label: "Sent", value: "sent" },
                  { label: "Accepted", value: "accepted" },
                  { label: "Rejected", value: "rejected" },
                  { label: "Expired", value: "expired" },
                ],
              },
            ]}
            pageSizeOptions={PAGE_SIZE_OPTIONS}
          />
        }
        emptyState={
          <EmptyState
            icon={FileTextIcon}
            title="No quotes found"
            description={
              q || status
                ? "Try different search or filters."
                : "Quotes will appear here once created."
            }
          />
        }
      />
    </div>
  );
}
