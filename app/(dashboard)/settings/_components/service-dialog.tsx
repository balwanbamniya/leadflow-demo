"use client";

import { useActionState, useEffect, useState } from "react";
import { saveService } from "@/actions/services";
import { FormField, SwitchField, TextareaField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { FormState } from "@/lib/action-state";
import { useSaveFeedback } from "./use-save-feedback";

const initialState: FormState = {};

export type ServiceValues = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  durationMinutes: number;
  priceFrom: string | null;
  sortOrder: number;
  isBookable: boolean;
  isPublic: boolean;
};

/** Add (no `service`) or edit a catalog entry. */
export function ServiceDialog({
  service,
  currency,
}: {
  service?: ServiceValues;
  currency: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, isPending] = useActionState(
    saveService,
    initialState,
  );
  useSaveFeedback(state, service ? "Service updated" : "Service added");
  const error = (field: string) => state.errors?.[field]?.[0];

  useEffect(() => {
    if (state.ok) setOpen(false);
  }, [state]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          service ? (
            <Button variant="ghost" size="sm">
              Edit
            </Button>
          ) : (
            <Button size="sm">Add service</Button>
          )
        }
      />
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{service ? "Edit service" : "New service"}</DialogTitle>
        </DialogHeader>
        <form action={formAction} className="space-y-4">
          <input type="hidden" name="id" value={service?.id ?? ""} />
          <FormField
            id="name"
            label="Name"
            defaultValue={service?.name}
            required
            error={error("name")}
          />
          <TextareaField
            id="description"
            label="Description"
            rows={3}
            hint="Shown to customers on your booking page."
            defaultValue={service?.description ?? ""}
            error={error("description")}
          />
          <div className="grid grid-cols-2 gap-3">
            <FormField
              id="durationMinutes"
              label="Duration (minutes)"
              type="number"
              min={5}
              step={5}
              defaultValue={service?.durationMinutes ?? 60}
              error={error("durationMinutes")}
            />
            <FormField
              id="priceFrom"
              label={`Price from (${currency})`}
              type="number"
              min={0}
              step="0.01"
              hint="Blank shows “price on request”."
              defaultValue={service?.priceFrom ?? ""}
              error={error("priceFrom")}
            />
            <FormField
              id="slug"
              label="URL slug"
              placeholder="auto from name"
              defaultValue={service?.slug ?? ""}
              error={error("slug")}
            />
            <FormField
              id="sortOrder"
              label="Order"
              type="number"
              min={0}
              hint="Lower shows first."
              defaultValue={service?.sortOrder ?? 0}
              error={error("sortOrder")}
            />
          </div>
          <SwitchField
            id="isBookable"
            label="Online booking"
            hint="Customers can pick a time slot for it."
            defaultChecked={service?.isBookable ?? true}
          />
          <SwitchField
            id="isPublic"
            label="Show on public site"
            hint="Off keeps it for internal quotes and appointments only."
            defaultChecked={service?.isPublic ?? true}
          />
          <DialogFooter>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Saving…" : "Save service"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
