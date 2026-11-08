"use client";

import { useActionState } from "react";
import { updateBookingRules } from "@/actions/settings";
import { FormField, SwitchField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import type { FormState } from "@/lib/action-state";
import { SLOT_INTERVALS } from "@/lib/settings-options";
import { useSaveFeedback } from "./use-save-feedback";

const initialState: FormState = {};

export type BookingRulesValues = {
  autoConfirmBookings: boolean;
  minNoticeHours: number;
  maxAdvanceDays: number;
  slotIntervalMinutes: number;
  bufferMinutes: number;
  concurrentBookings: number;
};

export function BookingRulesForm({
  values,
  timeZone,
}: {
  values: BookingRulesValues;
  timeZone: string;
}) {
  const [state, formAction, isPending] = useActionState(
    updateBookingRules,
    initialState,
  );
  useSaveFeedback(state, "Booking rules saved");
  const error = (field: string) => state.errors?.[field]?.[0];

  return (
    <form action={formAction} className="space-y-6">
      <SwitchField
        id="autoConfirmBookings"
        label="Confirm online bookings automatically"
        hint="Off: new bookings wait as requests until a team member confirms them."
        defaultChecked={values.autoConfirmBookings}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField
          id="minNoticeHours"
          label="Minimum notice (hours)"
          type="number"
          min={0}
          max={720}
          hint="How soon before a slot it can still be booked."
          defaultValue={values.minNoticeHours}
          error={error("minNoticeHours")}
        />
        <FormField
          id="maxAdvanceDays"
          label="Book up to (days ahead)"
          type="number"
          min={1}
          max={365}
          defaultValue={values.maxAdvanceDays}
          error={error("maxAdvanceDays")}
        />
        <div className="space-y-2">
          <Label htmlFor="slotIntervalMinutes">Start times every</Label>
          <NativeSelect
            id="slotIntervalMinutes"
            name="slotIntervalMinutes"
            defaultValue={String(values.slotIntervalMinutes)}
            className="w-full"
          >
            {SLOT_INTERVALS.map((minutes) => (
              <NativeSelectOption key={minutes} value={minutes}>
                {minutes} minutes
              </NativeSelectOption>
            ))}
          </NativeSelect>
          {error("slotIntervalMinutes") && (
            <p className="text-xs text-destructive">
              {error("slotIntervalMinutes")}
            </p>
          )}
        </div>
        <FormField
          id="bufferMinutes"
          label="Buffer between bookings (minutes)"
          type="number"
          min={0}
          max={240}
          hint="Travel or set-up time kept free after each booking."
          defaultValue={values.bufferMinutes}
          error={error("bufferMinutes")}
        />
        <FormField
          id="concurrentBookings"
          label="Bookings at the same time"
          type="number"
          min={1}
          max={50}
          hint="How many customers you can serve in one slot."
          defaultValue={values.concurrentBookings}
          error={error("concurrentBookings")}
        />
        <div className="space-y-2">
          <Label>Timezone</Label>
          <p className="h-10 content-center text-sm tabular text-foreground">
            {timeZone}
          </p>
          <p className="text-xs text-muted-foreground">
            Set per deployment with NEXT_PUBLIC_BUSINESS_TIMEZONE.
          </p>
        </div>
      </div>

      <Button type="submit" disabled={isPending}>
        {isPending ? "Saving…" : "Save booking rules"}
      </Button>
    </form>
  );
}
