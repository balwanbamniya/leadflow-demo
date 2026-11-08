import "server-only";
import {
  and,
  asc,
  desc,
  eq,
  gte,
  isNotNull,
  isNull,
  lte,
  type SQL,
} from "drizzle-orm";
import { db } from "@/db";
import { tasks } from "@/db/schema";
import { type Actor, scoped, taskScope } from "@/lib/permissions";
import { addDaysToKey, todayKey } from "@/lib/time";

const withLinks = {
  assignee: { columns: { id: true, name: true } },
  lead: { columns: { id: true, name: true } },
  customer: { columns: { id: true, name: true } },
  appointment: { columns: { id: true, title: true } },
} as const;

export type TaskWithLinks = Awaited<ReturnType<typeof listOpenTasks>>[number];

/** Open tasks, soonest due first. */
export async function listOpenTasks(viewer: Actor, filter?: SQL) {
  return db.query.tasks.findMany({
    where: scoped(taskScope(viewer), isNull(tasks.completedAt), filter),
    orderBy: [asc(tasks.dueDate), asc(tasks.createdAt)],
    with: withLinks,
    limit: 200,
  });
}

/** Done in the last two weeks, newest first. */
export async function listRecentlyDone(viewer: Actor, filter?: SQL) {
  return db.query.tasks.findMany({
    where: scoped(
      taskScope(viewer),
      isNotNull(tasks.completedAt),
      gte(tasks.dueDate, addDaysToKey(todayKey(), -14)),
      filter,
    ),
    orderBy: desc(tasks.completedAt),
    with: withLinks,
    limit: 30,
  });
}

/** Everything on a lead or customer page, open first. */
export async function tasksFor(
  viewer: Actor,
  target: { leadId?: string; customerId?: string },
) {
  const link = target.leadId
    ? eq(tasks.leadId, target.leadId)
    : target.customerId
      ? eq(tasks.customerId, target.customerId)
      : undefined;
  if (!link) return [];
  return db.query.tasks.findMany({
    where: scoped(taskScope(viewer), link),
    orderBy: [asc(tasks.completedAt), asc(tasks.dueDate)],
    with: withLinks,
    limit: 50,
  });
}

/** This person's open tasks due today or earlier — the dashboard widget and daily digest. */
export async function dueTasksFor(userId: string) {
  return db.query.tasks.findMany({
    where: and(
      eq(tasks.assignedTo, userId),
      isNull(tasks.completedAt),
      lte(tasks.dueDate, todayKey()),
    ),
    orderBy: asc(tasks.dueDate),
    with: withLinks,
    limit: 20,
  });
}
