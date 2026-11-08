"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { respondToQuote } from "@/actions/public";
import { FormField, TextareaField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { CtaButton } from "@/components/ui/cta-button";
import type { FormState } from "@/lib/action-state";
import { HONEYPOT_FIELD } from "@/lib/public-form-fields";
import { useKeepValuesSubmit } from "@/lib/use-keep-values-submit";
import { FormMessage } from "./contact-fields";
import { Turnstile } from "./turnstile";

const initialState: FormState = {};

/** Accept (with a typed name, as a light signature) or decline with a reason. */
export function QuoteResponse({ token }: { token: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"accept" | "decline">("accept");
  const [state, formAction, isPending] = useActionState(
    respondToQuote.bind(null, token),
    initialState,
  );
  const keepValuesSubmit = useKeepValuesSubmit(formAction);

  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state, router]);

  return (
    <form onSubmit={keepValuesSubmit} className="space-y-4">
      <input type="hidden" name="decision" value={mode} />
      <input
        type="text"
        name={HONEYPOT_FIELD}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
      />
      {mode === "accept" ? (
        <FormField
          id="name"
          label="Type your full name to accept"
          autoComplete="name"
          required
          error={state.errors?.name?.[0]}
        />
      ) : (
        <TextareaField
          id="reason"
          label="Mind telling us why? (optional)"
          rows={3}
        />
      )}
      <Turnstile />
      <FormMessage message={state.error} />
      <div className="flex flex-wrap items-center gap-3">
        {mode === "accept" ? (
          <>
            <CtaButton type="submit" disabled={isPending}>
              {isPending ? "Saving…" : "Accept quote"}
            </CtaButton>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setMode("decline")}
            >
              Decline instead
            </Button>
          </>
        ) : (
          <>
            <Button type="submit" variant="destructive" disabled={isPending}>
              {isPending ? "Saving…" : "Decline quote"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setMode("accept")}
            >
              Back
            </Button>
          </>
        )}
      </div>
    </form>
  );
}
