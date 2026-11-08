"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { type CreateLeadState, createLead } from "@/actions/leads";
import { FormField } from "@/components/form-field";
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
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { leadSourceLabels } from "@/lib/status-maps";

const initialState: CreateLeadState = {};

export function AddLeadDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, isPending] = useActionState(
    createLead,
    initialState,
  );

  useEffect(() => {
    if (state.ok) {
      toast.add(
        state.warning
          ? { title: state.warning, type: "warning" }
          : { title: "Lead created", type: "success" },
      );
      formRef.current?.reset();
      setOpen(false);
      router.refresh();
    }
  }, [state, router]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button>Add lead</Button>} />
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add lead</DialogTitle>
        </DialogHeader>
        <form
          ref={formRef}
          action={formAction}
          className="grid gap-4 sm:grid-cols-2"
        >
          <FormField
            id="name"
            label="Name"
            required
            error={state.errors?.name?.[0]}
            className="sm:col-span-2"
          />
          <FormField
            id="email"
            label="Email"
            type="email"
            required
            error={state.errors?.email?.[0]}
            className="sm:col-span-2"
          />
          <FormField id="phone" label="Phone" type="tel" />
          <FormField id="company" label="Company" />
          <FormField
            id="serviceRequested"
            label="Service requested"
            className="sm:col-span-2"
          />
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="source">Source</Label>
            <NativeSelect
              id="source"
              name="source"
              defaultValue="other"
              className="w-full"
            >
              {Object.entries(leadSourceLabels).map(([value, label]) => (
                <NativeSelectOption key={value} value={value}>
                  {label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="message">Message</Label>
            <Textarea id="message" name="message" rows={3} />
          </div>
          <DialogFooter className="sm:col-span-2">
            <Button type="submit" disabled={isPending}>
              {isPending ? "Creating…" : "Create lead"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
