import { and, desc, eq, ilike, or } from "drizzle-orm";
import { KanbanSquareIcon, ListIcon, UserPlusIcon } from "lucide-react";
import Link from "next/link";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SegmentedNav } from "@/components/segmented-nav";
import { LeadStatusBadge } from "@/components/status-badge";
import { db } from "@/db";
import { leads } from "@/db/schema";
import { getBusinessSettings } from "@/lib/business";
import { requireStaff } from "@/lib/dal";
import { formatDate, formatMoney } from "@/lib/format";
import { leadScope } from "@/lib/permissions";
import {
  countSelect,
  enumParam,
  likePattern,
  paginate,
  parsePageParam,
} from "@/lib/queries/pagination";
import { leadSourceLabels } from "@/lib/status-maps";
import { AddLeadDialog } from "./_components/add-lead-dialog";
import { LeadsBoard } from "./_components/leads-board";

const PAGE_SIZE_OPTIONS = [10, 25, 50];
const OPEN_STATUSES = new Set(["new", "contacted", "quote_sent"]);

type LeadRow = typeof leads.$inferSelect;

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{
    view?: string;
    status?: string;
    source?: string;
    q?: string;
    page?: string;
    pageSize?: string;
  }>;
}) {
  const user = await requireStaff();
  const params = await searchParams;
  const { currency } = await getBusinessSettings();
  const view = params.view === "list" ? "list" : "kanban";
  const status = enumParam(params.status, leads.status.enumValues);
  const source = enumParam(params.source, leads.source.enumValues);
  const q = params.q?.trim() ?? "";
  const like = q ? likePattern(q) : "";
  const page = parsePageParam(params.page);
  const pageSize = PAGE_SIZE_OPTIONS.includes(Number(params.pageSize))
    ? Number(params.pageSize)
    : PAGE_SIZE_OPTIONS[0];

  const conditions = [
    leadScope(user),
    status
      ? eq(leads.status, status as (typeof leads.status.enumValues)[number])
      : undefined,
    source
      ? eq(leads.source, source as (typeof leads.source.enumValues)[number])
      : undefined,
    like
      ? or(
          ilike(leads.name, like),
          ilike(leads.email, like),
          ilike(leads.company, like),
          ilike(leads.phone, like),
        )
      : undefined,
  ].filter(Boolean);

  const where = conditions.length ? and(...conditions) : undefined;

  const header = (
    <PageHeader
      eyebrow="§ II — Pipeline"
      title="Leads"
      description="Every enquiry, from first contact to won or lost."
      actions={
        <>
          <SegmentedNav
            label="Leads view"
            items={[
              {
                label: "Board",
                icon: KanbanSquareIcon,
                href: { query: { ...params, view: "kanban" } },
                active: view === "kanban",
              },
              {
                label: "List",
                icon: ListIcon,
                href: { query: { ...params, view: "list" } },
                active: view === "list",
              },
            ]}
          />
          <AddLeadDialog />
        </>
      }
    />
  );

  if (view === "kanban") {
    const allLeads = await db
      .select()
      .from(leads)
      .where(where)
      .orderBy(desc(leads.createdAt));

    const pipelineValue = allLeads
      .filter((lead) => OPEN_STATUSES.has(lead.status))
      .reduce((sum, lead) => sum + Number(lead.estimatedValue ?? 0), 0);
    const valued = allLeads.filter(
      (lead) => OPEN_STATUSES.has(lead.status) && lead.estimatedValue,
    ).length;

    return (
      <div className="space-y-8">
        {header}
        <p className="text-sm text-muted-foreground">
          Open pipeline:{" "}
          <span className="font-display text-base font-bold tabular text-foreground">
            {formatMoney(pipelineValue, currency)}
          </span>{" "}
          across {valued} valued lead{valued === 1 ? "" : "s"} · set a value on
          each lead with “Edit”.
        </p>
        <LeadsBoard leads={allLeads} currency={currency} />
      </div>
    );
  }

  const result = await paginate<LeadRow>(
    db.select(countSelect).from(leads).where(where),
    db
      .select()
      .from(leads)
      .where(where)
      .orderBy(desc(leads.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    { page, pageSize },
  );

  const columns: DataTableColumn<LeadRow>[] = [
    {
      id: "name",
      header: "Name",
      priority: "primary",
      cell: (lead) => (
        <Link
          href={`/leads/${lead.id}`}
          className="font-medium text-foreground hover:text-link"
        >
          {lead.name}
        </Link>
      ),
    },
    {
      id: "email",
      header: "Email",
      cell: (lead) => (
        <span className="text-muted-foreground">{lead.email ?? "—"}</span>
      ),
    },
    {
      id: "company",
      header: "Company",
      cell: (lead) => (
        <span className="text-muted-foreground">{lead.company ?? "—"}</span>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (lead) => <LeadStatusBadge status={lead.status} />,
    },
    {
      id: "value",
      header: "Value",
      cell: (lead) => (
        <span className="tabular text-muted-foreground">
          {lead.estimatedValue
            ? formatMoney(lead.estimatedValue, currency)
            : "—"}
        </span>
      ),
    },
    {
      id: "source",
      header: "Source",
      cell: (lead) => (
        <span className="text-muted-foreground capitalize">{lead.source}</span>
      ),
    },
    {
      id: "createdAt",
      header: "Created",
      cell: (lead) => (
        <span className="text-muted-foreground">
          {formatDate(lead.createdAt)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-8">
      {header}

      <DataTable
        columns={columns}
        rows={result.rows}
        rowKey={(lead) => lead.id}
        pagination={result}
        basePath="/leads"
        searchParams={{ ...params, view: "list" }}
        toolbar={
          <DataTableToolbar
            searchKey="q"
            searchPlaceholder="Name, email, company"
            filters={[
              {
                key: "status",
                label: "Status",
                options: [
                  { label: "All", value: "" },
                  { label: "New", value: "new" },
                  { label: "Contacted", value: "contacted" },
                  { label: "Quote Sent", value: "quote_sent" },
                  { label: "Won", value: "won" },
                  { label: "Lost", value: "lost" },
                ],
              },
              {
                key: "source",
                label: "Source",
                options: [
                  { label: "All", value: "" },
                  ...Object.entries(leadSourceLabels).map(([value, label]) => ({
                    label,
                    value,
                  })),
                ],
              },
            ]}
            pageSizeOptions={PAGE_SIZE_OPTIONS}
          />
        }
        emptyState={
          <EmptyState
            icon={UserPlusIcon}
            title="No leads found"
            description={
              q || status || source
                ? "Try different search or filters."
                : "Leads will appear here once captured."
            }
          />
        }
      />
    </div>
  );
}
