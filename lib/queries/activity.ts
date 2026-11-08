import { and, desc, eq, gte, lt } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs, user } from "@/db/schema";
import { businessDayRange, startOfBusinessDay } from "@/lib/time";
import { countSelect, type PaginationParams, paginate } from "./pagination";

export type ActivityFilters = {
  entityType?: string;
  action?: string;
  userId?: string;
  from?: string;
  to?: string;
};

export async function getActivityLog(
  filters: ActivityFilters,
  pagination: PaginationParams,
) {
  const conditions = [
    filters.entityType
      ? eq(activityLogs.entityType, filters.entityType)
      : undefined,
    filters.action ? eq(activityLogs.action, filters.action) : undefined,
    filters.userId ? eq(activityLogs.userId, filters.userId) : undefined,
    filters.from
      ? gte(activityLogs.createdAt, startOfBusinessDay(filters.from) as Date)
      : undefined,
    filters.to
      ? lt(activityLogs.createdAt, businessDayRange(filters.to)?.end as Date)
      : undefined,
  ].filter(Boolean);
  const where = conditions.length ? and(...conditions) : undefined;

  return paginate(
    db.select(countSelect).from(activityLogs).where(where),
    db.query.activityLogs.findMany({
      where,
      orderBy: desc(activityLogs.createdAt),
      limit: pagination.pageSize,
      offset: (pagination.page - 1) * pagination.pageSize,
      with: { user: true },
    }),
    pagination,
  );
}

/** For the activity log's "User" filter dropdown. */
export async function getActivityUsers() {
  return db
    .select({ id: user.id, name: user.name })
    .from(user)
    .orderBy(user.name);
}

/** For the activity log's "Action" filter dropdown. */
export async function getActivityActions(): Promise<string[]> {
  const rows = await db
    .selectDistinct({ action: activityLogs.action })
    .from(activityLogs)
    .orderBy(activityLogs.action);
  return rows.map((row) => row.action);
}
