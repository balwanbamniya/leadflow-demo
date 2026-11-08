"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { TextareaField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import type { ActionState } from "@/lib/action-state";

const initialState: ActionState = {};

/** A consequential action (void, refund…) that asks for a reason first. */
export function ReasonDialog({
  triggerLabel,
  title,
  description,
  reasonLabel,
  reasonRequired = false,
  confirmLabel,
  successMessage,
  hiddenFields,
  action,
  triggerVariant = "outline",
}: {
  triggerLabel: string;
  title: string;
  description: string;
  reasonLabel: string;
  reasonRequired?: boolean;
  confirmLabel: string;
  successMessage: string;
  hiddenFields: Record<string, string>;
  action: (prevState: ActionState, formData: FormData) => Promise<ActionState>;
  triggerVariant?: "outline" | "ghost" | "destructive";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, formAction, isPending] = useActionState(action, initialState);

  useEffect(() => {
    if (state.ok) {
      toast.add({ title: successMessage, type: "success" });
      setOpen(false);
      router.refresh();
    } else if (state.error) {
      toast.add({ title: state.error, type: "error" });
    }
  }, [state, successMessage, router]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant={triggerVariant} size="sm">
            {triggerLabel}
          </Button>
        }
      />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form action={formAction} className="space-y-4">
          {Object.entries(hiddenFields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <TextareaField
            id="reason"
            label={reasonLabel}
            rows={3}
            required={reasonRequired}
          />
          <DialogFooter>
            <Button type="submit" variant="destructive" disabled={isPending}>
              {isPending ? "Working…" : confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
