import { and, eq, gt, lte } from "drizzle-orm";
import { PageHeader } from "@/components/page-header";
import { SectionHeading } from "@/components/section-heading";
import { SegmentedNav } from "@/components/segmented-nav";
import { AddTaskDialog } from "@/components/tasks/add-task-dialog";
import { TaskList } from "@/components/tasks/task-list";
import { Card, CardContent } from "@/components/ui/card";
import { db } from "@/db";
import { tasks, user } from "@/db/schema";
import { requireStaff } from "@/lib/dal";
import { isOwner } from "@/lib/permissions";
import { listOpenTasks, listRecentlyDone } from "@/lib/queries/tasks";
import { addDaysToKey, todayKey } from "@/lib/time";

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ who?: string }>;
}) {
  const viewer = await requireStaff();
  const owner = isOwner(viewer);
  const everyone = owner && (await searchParams).who === "all";
  const mine = everyone ? undefined : eq(tasks.assignedTo, viewer.id);
  const today = todayKey();

  const [overdueOrToday, upcoming, done, team] = await Promise.all([
    listOpenTasks(viewer, and(mine, lte(tasks.dueDate, today))),
    listOpenTasks(viewer, and(mine, gt(tasks.dueDate, today))),
    listRecentlyDone(viewer, mine),
    owner
      ? db.query.user.findMany({
          where: (table, { inArray, isNull, and: both }) =>
            both(
              inArray(table.role, ["owner", "staff"]),
              isNull(table.deactivatedAt),
            ),
          columns: { id: true, name: true },
          orderBy: user.name,
        })
      : Promise.resolve(undefined),
  ]);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="§ III — Follow-ups"
        title="Tasks"
        description="Calls to make, quotes to chase, jobs to prepare. Due-today tasks also arrive in the morning digest email."
        actions={
          <>
            {owner && (
              <SegmentedNav
                label="Whose tasks"
                items={[
                  {
                    label: "Mine",
                    href: { pathname: "/tasks" },
                    active: !everyone,
                  },
                  {
                    label: "Everyone",
                    href: { pathname: "/tasks", query: { who: "all" } },
                    active: everyone,
                  },
                ]}
              />
            )}
            <AddTaskDialog
              defaultDue={addDaysToKey(today, 1)}
              team={team}
              viewerId={viewer.id}
              size="default"
            />
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-2">
            <SectionHeading>Today &amp; overdue</SectionHeading>
            <TaskList
              tasks={overdueOrToday}
              showAssignee={everyone}
              emptyText="Nothing due today."
            />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-2">
            <SectionHeading>Coming up</SectionHeading>
            <TaskList
              tasks={upcoming}
              showAssignee={everyone}
              emptyText="Nothing planned yet."
            />
          </CardContent>
        </Card>
      </div>

      <section className="space-y-2">
        <SectionHeading>Done recently</SectionHeading>
        <TaskList
          tasks={done}
          showAssignee={everyone}
          emptyText="Ticked-off tasks show here for two weeks."
        />
      </section>
    </div>
  );
}
