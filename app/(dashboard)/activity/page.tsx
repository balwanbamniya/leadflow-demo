import { HistoryIcon } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { requireRole } from "@/lib/dal";
import { formatDateTime } from "@/lib/format";
import {
  getActivityActions,
  getActivityLog,
  getActivityUsers,
} from "@/lib/queries/activity";
import { dayParam, parsePageParam } from "@/lib/queries/pagination";

const PAGE_SIZE_OPTIONS = [10, 25, 50];

/** Shown when no signed-in user performed the action. */
const actorLabels: Record<string, string> = {
  system: "System",
  customer: "Customer",
  public: "Website visitor",
  whatsapp: "WhatsApp",
  email: "Email",
};

type ActivityRow = Awaited<ReturnType<typeof getActivityLog>>["rows"][number];

function formatLabel(value: string) {
  return value
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<{
    entityType?: string;
    action?: string;
    userId?: string;
    from?: string;
    to?: string;
    page?: string;
    pageSize?: string;
  }>;
}) {
  await requireRole("owner");

  const params = await searchParams;
  const entityType = params.entityType ?? "";
  const action = params.action ?? "";
  const userId = params.userId ?? "";
  const from = dayParam(params.from);
  const to = dayParam(params.to);
  const page = parsePageParam(params.page);
  const pageSize = PAGE_SIZE_OPTIONS.includes(Number(params.pageSize))
    ? Number(params.pageSize)
    : PAGE_SIZE_OPTIONS[0];

  const [result, users, actions] = await Promise.all([
    getActivityLog(
      { entityType, action, userId, from, to },
      { page, pageSize },
    ),
    getActivityUsers(),
    getActivityActions(),
  ]);

  const columns: DataTableColumn<ActivityRow>[] = [
    {
      id: "createdAt",
      header: "Timestamp",
      priority: "primary",
      cell: (entry) => (
        <span className="font-medium tabular text-foreground">
          {formatDateTime(entry.createdAt)}
        </span>
      ),
    },
    {
      id: "user",
      header: "User",
      cell: (entry) => (
        <span className="text-muted-foreground">
          {entry.user?.name ?? actorLabels[entry.actorType] ?? "—"}
        </span>
      ),
    },
    {
      id: "entity",
      header: "Entity",
      cell: (entry) => (
        <span className="text-muted-foreground capitalize">
          {entry.entityType}
        </span>
      ),
    },
    {
      id: "action",
      header: "Action",
      cell: (entry) => (
        <span className="text-muted-foreground">
          {formatLabel(entry.action)}
        </span>
      ),
    },
    {
      id: "details",
      header: "Details",
      cell: (entry) =>
        entry.metadata && Object.keys(entry.metadata).length > 0 ? (
          <span className="text-muted-foreground">
            {Object.entries(entry.metadata)
              .map(([key, value]) => `${key}: ${value}`)
              .join(", ")}
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="§ VII — Ledger"
        title="Activity"
        description="An audit trail of every change across the workspace."
      />

      <DataTable
        columns={columns}
        rows={result.rows}
        rowKey={(entry) => entry.id}
        pagination={result}
        basePath="/activity"
        searchParams={params}
        toolbar={
          <DataTableToolbar
            filters={[
              {
                key: "entityType",
                label: "Entity",
                options: [
                  { label: "All", value: "" },
                  { label: "Lead", value: "lead" },
                  { label: "Customer", value: "customer" },
                  { label: "Appointment", value: "appointment" },
                  { label: "Quote", value: "quote" },
                  { label: "Invoice", value: "invoice" },
                ],
              },
              {
                key: "action",
                label: "Action",
                options: [
                  { label: "All", value: "" },
                  ...actions.map((value) => ({
                    label: formatLabel(value),
                    value,
                  })),
                ],
              },
              {
                key: "userId",
                label: "User",
                options: [
                  { label: "All", value: "" },
                  ...users.map((row) => ({
                    label: row.name,
                    value: row.id,
                  })),
                ],
              },
            ]}
            dateRange={{ fromKey: "from", toKey: "to" }}
            pageSizeOptions={PAGE_SIZE_OPTIONS}
          />
        }
        emptyState={
          <EmptyState
            icon={HistoryIcon}
            title="No activity found"
            description={
              entityType || action || userId || from || to
                ? "Try different filters."
                : "Activity will appear here as actions are taken."
            }
          />
        }
      />
    </div>
  );
}
