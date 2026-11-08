"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { type CreateLeadState, updateLead } from "@/actions/leads";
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
import { toast } from "@/components/ui/toast";
import { useKeepValuesSubmit } from "@/lib/use-keep-values-submit";

const initialState: CreateLeadState = {};

export type EditableLead = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  serviceRequested: string | null;
  estimatedValue: string | null;
};

export function EditLeadDialog({
  lead,
  currencySymbol,
}: {
  lead: EditableLead;
  currencySymbol: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, formAction, isPending] = useActionState(
    updateLead.bind(null, lead.id),
    initialState,
  );
  const keepValuesSubmit = useKeepValuesSubmit(formAction);
  const error = (field: string) => state.errors?.[field]?.[0];

  useEffect(() => {
    if (state.ok) {
      toast.add({ title: "Lead updated", type: "success" });
      setOpen(false);
      router.refresh();
    }
  }, [state, router]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline">Edit</Button>} />
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit lead</DialogTitle>
        </DialogHeader>
        <form onSubmit={keepValuesSubmit} className="space-y-4">
          {error("form") && (
            <p role="alert" className="text-sm text-destructive">
              {error("form")}
            </p>
          )}
          <FormField
            id="lead-name"
            name="name"
            label="Name"
            defaultValue={lead.name}
            required
            error={error("name")}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="lead-email"
              name="email"
              type="email"
              label="Email"
              defaultValue={lead.email ?? ""}
              error={error("email")}
            />
            <FormField
              id="lead-phone"
              name="phone"
              type="tel"
              label="Phone"
              defaultValue={lead.phone ?? ""}
              error={error("phone")}
            />
          </div>
          <FormField
            id="lead-company"
            name="company"
            label="Company"
            defaultValue={lead.company ?? ""}
            error={error("company")}
          />
          <FormField
            id="lead-service"
            name="serviceRequested"
            label="Service requested"
            defaultValue={lead.serviceRequested ?? ""}
            error={error("serviceRequested")}
          />
          <FormField
            id="lead-value"
            name="estimatedValue"
            type="number"
            min={0}
            step="1"
            label={`Estimated value (${currencySymbol})`}
            hint="What the job is likely worth — adds up to the pipeline value."
            defaultValue={
              lead.estimatedValue ? Number(lead.estimatedValue) : ""
            }
            error={error("estimatedValue")}
          />
          <DialogFooter>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Saving…" : "Save lead"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
