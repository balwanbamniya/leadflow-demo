"use client";

import { useActionState } from "react";
import { updateReviewSettings } from "@/actions/settings";
import { FormField, SwitchField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/action-state";
import { useKeepValuesSubmit } from "@/lib/use-keep-values-submit";
import { useSaveFeedback } from "./use-save-feedback";

const initialState: FormState = {};

export function ReviewSettingsForm({
  googleReviewUrl,
  autoReviewRequests,
}: {
  googleReviewUrl: string | null;
  autoReviewRequests: boolean;
}) {
  const [state, formAction, isPending] = useActionState(
    updateReviewSettings,
    initialState,
  );
  const keepValuesSubmit = useKeepValuesSubmit(formAction);
  useSaveFeedback(state, "Review settings saved");

  return (
    <form onSubmit={keepValuesSubmit} className="space-y-4">
      <FormField
        id="googleReviewUrl"
        type="url"
        label="Google review link"
        placeholder="https://g.page/r/…/review"
        hint="In Google Business Profile: Ask for reviews → copy the link."
        defaultValue={googleReviewUrl ?? ""}
        error={state.errors?.googleReviewUrl?.[0]}
      />
      <SwitchField
        id="autoReviewRequests"
        label="Ask automatically when a job is marked completed"
        hint="Goes by WhatsApp when it can be delivered, otherwise by email — once per job."
        defaultChecked={autoReviewRequests}
      />
      <Button type="submit" disabled={isPending}>
        {isPending ? "Saving…" : "Save review settings"}
      </Button>
    </form>
  );
}
