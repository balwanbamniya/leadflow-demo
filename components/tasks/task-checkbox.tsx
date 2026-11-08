"use client";

import { CheckIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { setTaskDone } from "@/actions/tasks";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

const boxClass =
  "flex size-5 shrink-0 items-center justify-center rounded-sm border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Tick a task off (or back on); optimistic so it feels instant. */
export function TaskCheckbox({
  taskId,
  done,
  title,
}: {
  taskId: string;
  done: boolean;
  title: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [checked, setChecked] = useOptimistic(done);

  return (
    <button
      type="button"
      aria-pressed={checked}
      aria-label={checked ? `Reopen “${title}”` : `Mark “${title}” done`}
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          setChecked(!checked);
          const result = await setTaskDone(taskId, !checked);
          if (!result.ok) {
            toast.add({ title: result.error ?? "Not saved", type: "error" });
            return;
          }
          router.refresh();
        })
      }
      className={cn(
        boxClass,
        checked
          ? "border-success bg-success text-background"
          : "border-border bg-card hover:border-foreground/40",
      )}
    >
      {checked && <CheckIcon className="size-3.5" aria-hidden="true" />}
    </button>
  );
}
