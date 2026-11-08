import Link from "next/link";
import {
  Card,
  CardContent,
  CardEyebrow,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { dueTasksFor } from "@/lib/queries/tasks";
import { cn } from "@/lib/utils";
import { TaskList } from "./task-list";

/** Dashboard widget: my tasks due today, plus anything overdue. */
export async function DueTodayCard({
  userId,
  className,
}: {
  userId: string;
  className?: string;
}) {
  const due = await dueTasksFor(userId);
  return (
    <Card className={cn(className)}>
      <CardHeader>
        <CardEyebrow>Tasks</CardEyebrow>
        <CardTitle className="flex items-baseline justify-between gap-3">
          Due today
          <Link
            href="/tasks"
            className="eyebrow font-normal text-link hover:underline"
          >
            All tasks
          </Link>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <TaskList tasks={due} emptyText="Nothing due — nice work." />
      </CardContent>
    </Card>
  );
}
