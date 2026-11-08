import { asc, desc, gte, ilike, isNotNull, isNull, or } from "drizzle-orm";
import { UsersIcon } from "lucide-react";
import Link from "next/link";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { requireStaff } from "@/lib/dal";
import { formatDate } from "@/lib/format";
import { can, customerScope, scoped } from "@/lib/permissions";
import {
  countSelect,
  likePattern,
  paginate,
  parsePageParam,
  sortParam,
} from "@/lib/queries/pagination";
import { businessMonthKey, startOfBusinessDay } from "@/lib/time";
import { AddCustomerDialog } from "./_components/add-customer-dialog";

type Customer = typeof customers.$inferSelect;

const PAGE_SIZE_OPTIONS = [10, 25, 50];

const SORT_COLUMNS = {
  name: customers.name,
  email: customers.email,
  company: customers.company,
  createdAt: customers.createdAt,
} as const;

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    page?: string;
    pageSize?: string;
    sort?: string;
    dir?: string;
    archived?: string;
  }>;
}) {
  const user = await requireStaff();
  const params = await searchParams;
  const showArchived = params.archived === "1" && can.archiveCustomers(user);
  const scope = customerScope(user);
  const q = params.q?.trim() ?? "";
  const like = q ? likePattern(q) : "";
  const page = parsePageParam(params.page);
  const pageSize = PAGE_SIZE_OPTIONS.includes(Number(params.pageSize))
    ? Number(params.pageSize)
    : PAGE_SIZE_OPTIONS[0];

  const sortColumnId = sortParam(params.sort, SORT_COLUMNS, "name");
  const sortDirection = params.dir === "desc" ? "desc" : "asc";
  const sortColumn = SORT_COLUMNS[sortColumnId as keyof typeof SORT_COLUMNS];
  const orderBy = sortDirection === "desc" ? desc(sortColumn) : asc(sortColumn);

  const startOfMonth = startOfBusinessDay(
    `${businessMonthKey(new Date())}-01`,
  ) as Date;

  const where = scoped(
    scope,
    showArchived
      ? isNotNull(customers.archivedAt)
      : isNull(customers.archivedAt),
    like
      ? or(
          ilike(customers.name, like),
          ilike(customers.email, like),
          ilike(customers.company, like),
        )
      : undefined,
  );
  const active = scoped(scope, isNull(customers.archivedAt));

  const [[{ count: totalCount }], [{ count: newThisMonth }], result] =
    await Promise.all([
      db.select(countSelect).from(customers).where(active),
      db
        .select(countSelect)
        .from(customers)
        .where(scoped(active, gte(customers.createdAt, startOfMonth))),
      paginate(
        db.select(countSelect).from(customers).where(where),
        db
          .select()
          .from(customers)
          .where(where)
          .orderBy(orderBy)
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        { page, pageSize },
      ),
    ]);

  const columns: DataTableColumn<Customer>[] = [
    {
      id: "name",
      header: "Name",
      priority: "primary",
      sortable: true,
      cell: (customer) => (
        <Link
          href={`/customers/${customer.id}`}
          className="font-medium text-foreground hover:text-link"
        >
          {customer.name}
        </Link>
      ),
    },
    {
      id: "email",
      header: "Email",
      sortable: true,
      cell: (customer) => (
        <span className="text-muted-foreground">{customer.email}</span>
      ),
    },
    {
      id: "company",
      header: "Company",
      sortable: true,
      cell: (customer) => (
        <span className="text-muted-foreground">{customer.company ?? "—"}</span>
      ),
    },
    {
      id: "phone",
      header: "Phone",
      cell: (customer) => (
        <span className="text-muted-foreground">{customer.phone ?? "—"}</span>
      ),
    },
    {
      id: "createdAt",
      header: "Created",
      sortable: true,
      cell: (customer) => (
        <span className="text-muted-foreground">
          {formatDate(customer.createdAt)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="§ III — Clientele"
        title="Customers"
        description="Everyone you have quoted, booked or billed."
        actions={<AddCustomerDialog />}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:w-2/3">
        <StatCard index={1} label="Active customers" value={totalCount} />
        <StatCard index={2} label="New this month" value={newThisMonth} />
      </div>

      <DataTable
        columns={columns}
        rows={result.rows}
        rowKey={(customer) => customer.id}
        pagination={result}
        basePath="/customers"
        searchParams={params}
        sort={{ column: sortColumnId, direction: sortDirection }}
        toolbar={
          <DataTableToolbar
            searchKey="q"
            searchPlaceholder="Name, email, company"
            pageSizeOptions={PAGE_SIZE_OPTIONS}
            filters={
              can.archiveCustomers(user)
                ? [
                    {
                      key: "archived",
                      label: "Show",
                      options: [
                        { value: "", label: "Active" },
                        { value: "1", label: "Archived" },
                      ],
                    },
                  ]
                : undefined
            }
          />
        }
        emptyState={
          <EmptyState
            icon={UsersIcon}
            title="No customers found"
            description={
              q
                ? "Try a different search term."
                : "Customers will appear here once added."
            }
          />
        }
      />
    </div>
  );
}
