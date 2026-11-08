import {
  ChevronDownIcon,
  ChevronsUpDownIcon,
  ChevronUpIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { buildPageHref, type PaginatedResult } from "@/lib/queries/pagination";
import { cn } from "@/lib/utils";

export type DataTableColumn<T> = {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Header becomes a Link toggling `sort`/`dir` query params. */
  sortable?: boolean;
  className?: string;
  /** Controls the mobile card layout: "primary" becomes the card title, everything else a label/value row. Defaults to the first column. */
  priority?: "primary" | "secondary";
};

export type DataTableProps<T> = {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  pagination: Pick<
    PaginatedResult<T>,
    "page" | "pageSize" | "totalCount" | "totalPages"
  >;
  basePath: string;
  /** Current query params, preserved across pagination/sort links. */
  searchParams: Record<string, string | undefined>;
  emptyState: ReactNode;
  sort?: { column: string; direction: "asc" | "desc" };
  toolbar?: ReactNode;
  rowClassName?: (row: T) => string | undefined;
};

const desktopPanelClass =
  "hidden overflow-hidden px-2 pt-2 rounded-lg bg-card ring-1 ring-border/70 sm:block";

const mobileCardClass =
  "p-4 pt-5 rounded-t-[1.25rem] rounded-b-sm bg-card ring-1 ring-border/70";

function buildSortHref(
  basePath: string,
  searchParams: Record<string, string | undefined>,
  columnId: string,
  currentSort?: { column: string; direction: "asc" | "desc" },
) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (value) params.set(key, value);
  }
  const nextDirection =
    currentSort?.column === columnId && currentSort.direction === "asc"
      ? "desc"
      : "asc";
  params.set("sort", columnId);
  params.set("dir", nextDirection);
  params.set("page", "1");
  return `${basePath}?${params.toString()}`;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  pagination,
  basePath,
  searchParams,
  emptyState,
  sort,
  toolbar,
  rowClassName,
}: DataTableProps<T>) {
  const { page, totalPages } = pagination;
  const primaryColumn =
    columns.find((column) => column.priority === "primary") ?? columns[0];
  const secondaryColumns = columns.filter(
    (column) => column.id !== primaryColumn.id,
  );

  return (
    <div className="space-y-4">
      {toolbar}

      {rows.length === 0 ? (
        emptyState
      ) : (
        <>
          <div className={desktopPanelClass}>
            <Table>
              <TableHeader>
                <TableRow>
                  {columns.map((column) => (
                    <TableHead key={column.id} className={column.className}>
                      {column.sortable ? (
                        <Link
                          href={buildSortHref(
                            basePath,
                            searchParams,
                            column.id,
                            sort,
                          )}
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
                          {column.header}
                          {sort?.column === column.id ? (
                            sort.direction === "asc" ? (
                              <ChevronUpIcon
                                className="size-3.5"
                                aria-hidden="true"
                              />
                            ) : (
                              <ChevronDownIcon
                                className="size-3.5"
                                aria-hidden="true"
                              />
                            )
                          ) : (
                            <ChevronsUpDownIcon
                              className="size-3.5 text-muted-foreground/50"
                              aria-hidden="true"
                            />
                          )}
                        </Link>
                      ) : (
                        column.header
                      )}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={rowKey(row)} className={rowClassName?.(row)}>
                    {columns.map((column) => (
                      <TableCell key={column.id} className={column.className}>
                        {column.cell(row)}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="grid gap-3 sm:hidden">
            {rows.map((row) => (
              <div
                key={rowKey(row)}
                className={cn(mobileCardClass, rowClassName?.(row))}
              >
                <div className="font-medium text-foreground">
                  {primaryColumn.cell(row)}
                </div>
                {secondaryColumns.length > 0 && (
                  <dl className="mt-2 space-y-1">
                    {secondaryColumns.map((column) => {
                      const value = column.cell(row);
                      if (value === null || value === undefined) return null;
                      return (
                        <div
                          key={column.id}
                          className="flex items-center justify-between gap-3 py-1.5 text-sm border-t border-hairline"
                        >
                          {column.header && (
                            <dt className="eyebrow text-muted-foreground">
                              {column.header}
                            </dt>
                          )}
                          <dd className="ml-auto text-right text-foreground">
                            {value}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {rows.length > 0 && totalPages > 1 && (
        <Pagination>
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                href={
                  page <= 1
                    ? undefined
                    : buildPageHref(basePath, searchParams, page - 1)
                }
                aria-disabled={page <= 1}
                className={page <= 1 ? "pointer-events-none opacity-50" : ""}
              />
            </PaginationItem>
            <PaginationItem>
              <span className="px-3 font-nouveau text-sm italic text-muted-foreground">
                Page {page} of {totalPages}
              </span>
            </PaginationItem>
            <PaginationItem>
              <PaginationNext
                href={
                  page >= totalPages
                    ? undefined
                    : buildPageHref(basePath, searchParams, page + 1)
                }
                aria-disabled={page >= totalPages}
                className={
                  page >= totalPages ? "pointer-events-none opacity-50" : ""
                }
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      )}
    </div>
  );
}
