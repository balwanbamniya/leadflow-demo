"use client";

import { useActionState, useEffect, useRef } from "react";
import { addTimeOff } from "@/actions/settings";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import type { FormState } from "@/lib/action-state";
import { useSaveFeedback } from "./use-save-feedback";

const initialState: FormState = {};

export function TimeOffForm({
  staff,
  today,
}: {
  staff: { id: string; name: string }[];
  /** Business-timezone "yyyy-MM-dd", the earliest selectable day. */
  today: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, isPending] = useActionState(
    addTimeOff,
    initialState,
  );
  useSaveFeedback(state, "Time off added");
  const error = (field: string) => state.errors?.[field]?.[0];

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form
      ref={formRef}
      action={formAction}
      className="grid gap-4 sm:grid-cols-2"
    >
      <div className="space-y-2">
        <Label htmlFor="staffId">Who</Label>
        <NativeSelect id="staffId" name="staffId" className="w-full">
          <NativeSelectOption value="">
            Whole business (closed)
          </NativeSelectOption>
          {staff.map((member) => (
            <NativeSelectOption key={member.id} value={member.id}>
              {member.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        {error("staffId") && (
          <p className="text-xs text-destructive">{error("staffId")}</p>
        )}
      </div>
      <FormField
        id="reason"
        label="Reason"
        placeholder="e.g. Diwali, annual leave"
        error={error("reason")}
      />
      <FormField
        id="startDate"
        label="First day"
        type="date"
        min={today}
        required
        error={error("startDate")}
      />
      <FormField
        id="endDate"
        label="Last day"
        type="date"
        min={today}
        required
        error={error("endDate")}
      />
      <div className="sm:col-span-2">
        <Button type="submit" variant="outline" disabled={isPending}>
          {isPending ? "Adding…" : "Add time off"}
        </Button>
      </div>
    </form>
  );
}
