"use client";

import { useActionState } from "react";
import { updateAutoReply } from "@/actions/settings";
import { SwitchField, TextareaField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/action-state";
import { useKeepValuesSubmit } from "@/lib/use-keep-values-submit";
import { useSaveFeedback } from "./use-save-feedback";

const initialState: FormState = {};

const SUGGESTED =
  "Hi {{name}}, thanks for messaging us! We'll reply shortly. Want to pick a time now? {{booking_link}}";

export function AutoReplyForm({ value }: { value: string | null }) {
  const [state, formAction, isPending] = useActionState(
    updateAutoReply,
    initialState,
  );
  const keepValuesSubmit = useKeepValuesSubmit(formAction);
  useSaveFeedback(state, "Auto-reply saved");
  return (
    <form onSubmit={keepValuesSubmit} className="space-y-4">
      <SwitchField
        id="autoReplyEnabled"
        label="Greet first-time WhatsApp contacts"
        hint="Sent once, right after their first message — a good place for the booking link."
        defaultChecked={Boolean(value)}
      />
      <TextareaField
        id="whatsappAutoReply"
        label="Greeting"
        rows={3}
        defaultValue={value ?? SUGGESTED}
        error={state.errors?.whatsappAutoReply?.[0]}
      />
      <Button type="submit" disabled={isPending}>
        {isPending ? "Saving…" : "Save auto-reply"}
      </Button>
    </form>
  );
}
