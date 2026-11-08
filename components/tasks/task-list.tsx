import Link from "next/link";
import { deleteTask } from "@/actions/tasks";
import { MutationForm } from "@/components/mutation-form";
import { formatDate } from "@/lib/format";
import type { TaskWithLinks } from "@/lib/queries/tasks";
import { addDaysToKey, todayKey } from "@/lib/time";
import { cn } from "@/lib/utils";
import { TaskCheckbox } from "./task-checkbox";

function dueLabel(dueDate: string, today: string) {
  if (dueDate < today)
    return {
      text: `Overdue · ${formatDate(dueDate)}`,
      tone: "text-destructive",
    };
  if (dueDate === today) return { text: "Today", tone: "text-warning" };
  if (dueDate === addDaysToKey(today, 1))
    return { text: "Tomorrow", tone: "text-muted-foreground" };
  return { text: formatDate(dueDate), tone: "text-muted-foreground" };
}

function linkFor(task: TaskWithLinks) {
  if (task.lead)
    return { href: `/leads/${task.lead.id}`, label: task.lead.name };
  if (task.customer) {
    return {
      href: `/customers/${task.customer.id}`,
      label: task.customer.name,
    };
  }
  if (task.appointment) {
    return {
      href: `/appointments/${task.appointment.id}`,
      label: task.appointment.title,
    };
  }
  return null;
}

/** Checklist rows: tick box, title, due label, linked record and who's on it. */
export function TaskList({
  tasks,
  showAssignee = false,
  showLinks = true,
  emptyText = "Nothing to do here.",
}: {
  tasks: TaskWithLinks[];
  showAssignee?: boolean;
  showLinks?: boolean;
  emptyText?: string;
}) {
  const today = todayKey();
  if (tasks.length === 0) {
    return (
      <p className="py-3 font-nouveau text-sm italic text-muted-foreground">
        {emptyText}
      </p>
    );
  }
  return (
    <ul className="divide-y divide-hairline">
      {tasks.map((task) => {
        const done = Boolean(task.completedAt);
        const due = dueLabel(task.dueDate, today);
        const link = showLinks ? linkFor(task) : null;
        return (
          <li key={task.id} className="flex items-start gap-3 py-3">
            <TaskCheckbox taskId={task.id} done={done} title={task.title} />
            <div className="min-w-0 flex-1 text-sm">
              <p
                className={cn(
                  "font-medium",
                  done
                    ? "text-muted-foreground line-through"
                    : "text-foreground",
                )}
              >
                {task.title}
              </p>
              <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                {!done && <span className={due.tone}>{due.text}</span>}
                {done && <span>Done</span>}
                {link && (
                  <Link href={link.href} className="text-link hover:underline">
                    {link.label}
                  </Link>
                )}
                {showAssignee && task.assignee && (
                  <span>· {task.assignee.name}</span>
                )}
              </p>
              {task.notes && (
                <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">
                  {task.notes}
                </p>
              )}
            </div>
            <MutationForm
              action={deleteTask.bind(null, task.id)}
              label="Delete"
              successMessage="Task deleted"
              variant="ghost"
            />
          </li>
        );
      })}
    </ul>
  );
}
