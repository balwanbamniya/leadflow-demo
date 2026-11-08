"use client";

import { PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { createTask } from "@/actions/tasks";
import { FormField, TextareaField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { toast } from "@/components/ui/toast";
import type { FormState } from "@/lib/action-state";
import { useKeepValuesSubmit } from "@/lib/use-keep-values-submit";

const initialState: FormState = {};

/** New task, optionally linked to a lead, customer or booking; owners can assign it to anyone. */
export function AddTaskDialog({
  defaultDue,
  defaultTitle = "",
  team,
  viewerId,
  links = {},
  size = "sm",
}: {
  defaultDue: string;
  defaultTitle?: string;
  /** Owners get an assignee picker; staff tasks are their own. */
  team?: { id: string; name: string }[];
  viewerId: string;
  links?: { leadId?: string; customerId?: string; appointmentId?: string };
  size?: "sm" | "default";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, formAction, isPending] = useActionState(
    createTask,
    initialState,
  );
  const keepValuesSubmit = useKeepValuesSubmit(formAction);
  const error = (field: string) => state.errors?.[field]?.[0];

  useEffect(() => {
    if (state.ok) {
      toast.add({ title: "Task added", type: "success" });
      setOpen(false);
      router.refresh();
    } else if (state.error) {
      toast.add({ title: state.error, type: "error" });
    }
  }, [state, router]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="outline" size={size}>
            <PlusIcon aria-hidden="true" />
            Add task
          </Button>
        }
      />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New task</DialogTitle>
        </DialogHeader>
        <form onSubmit={keepValuesSubmit} className="space-y-4">
          {Object.entries(links).map(
            ([name, value]) =>
              value && (
                <input key={name} type="hidden" name={name} value={value} />
              ),
          )}
          <FormField
            id="task-title"
            name="title"
            label="What needs doing?"
            defaultValue={defaultTitle}
            required
            error={error("title")}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="task-due"
              name="dueDate"
              type="date"
              label="Due"
              defaultValue={defaultDue}
              required
              error={error("dueDate")}
            />
            {team && team.length > 1 && (
              <div className="space-y-2">
                <Label htmlFor="task-assignee">For</Label>
                <NativeSelect
                  id="task-assignee"
                  name="assignedTo"
                  defaultValue={viewerId}
                  className="w-full"
                >
                  {team.map((member) => (
                    <NativeSelectOption key={member.id} value={member.id}>
                      {member.id === viewerId
                        ? `${member.name} (me)`
                        : member.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            )}
          </div>
          <TextareaField
            id="task-notes"
            name="notes"
            label="Notes (optional)"
            rows={2}
            error={error("notes")}
          />
          <DialogFooter>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Saving…" : "Add task"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
