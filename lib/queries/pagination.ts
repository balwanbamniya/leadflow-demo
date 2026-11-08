import { type SQL, sql } from "drizzle-orm";

export type PaginationParams = {
  page: number;
  pageSize: number;
};

export type PaginatedResult<T> = {
  rows: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
};

/**
 * Runs a count query and a rows query in parallel and shapes the result.
 * Callers build both queries themselves (same `where`, rows query already
 * carrying `.limit`/`.offset`) — this only standardizes the count+rows+page
 * math every list page was repeating, not the query construction itself.
 */
export async function paginate<T>(
  countQuery: Promise<{ count: number }[]>,
  rowsQuery: Promise<T[]>,
  { page, pageSize }: PaginationParams,
): Promise<PaginatedResult<T>> {
  const [[{ count: totalCount }], rows] = await Promise.all([
    countQuery,
    rowsQuery,
  ]);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  return { rows, page, pageSize, totalCount, totalPages };
}

export function parsePageParam(raw: string | undefined): number {
  return Math.max(1, Number(raw) || 1);
}

/** `select(countSelect)` shorthand, replacing the `sql<number>\`count(*)::int\`` literal duplicated per page. */
export const countSelect: { count: SQL<number> } = {
  count: sql<number>`count(*)::int`,
};

export function buildPageHref(
  basePath: string,
  currentParams: Record<string, string | undefined>,
  targetPage: number,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(currentParams)) {
    if (value) search.set(key, value);
  }
  search.set("page", String(targetPage));
  return `${basePath}?${search.toString()}`;
}

/** A query-string value narrowed to an enum's members — anything else reads as unset instead of reaching Postgres as an invalid enum. */
export function enumParam<T extends string>(
  raw: string | undefined,
  values: readonly T[],
): T | "" {
  return values.includes(raw as T) ? (raw as T) : "";
}

/** A `yyyy-MM-dd` query-string value, or "" when missing or malformed. */
export function dayParam(raw: string | undefined): string {
  return raw &&
    /^\d{4}-\d{2}-\d{2}$/.test(raw) &&
    !Number.isNaN(Date.parse(raw))
    ? raw
    : "";
}

/** Own keys only — `"toString" in SORT_COLUMNS` is true via the prototype. */
export function sortParam<T extends Record<string, unknown>>(
  raw: string | undefined,
  columns: T,
  fallback: keyof T & string,
): keyof T & string {
  return raw && Object.hasOwn(columns, raw) ? raw : fallback;
}

/** Escapes Postgres ILIKE wildcards (%, _, \) and wraps in %…% for substring matching. */
export function likePattern(raw: string): string {
  return `%${raw.trim().replace(/[%_\\]/g, (char) => `\\${char}`)}%`;
}
