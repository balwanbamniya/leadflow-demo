"use client";

import { type FormEvent, startTransition } from "react";

/**
 * React 19 clears uncontrolled fields after every `<form action>` run — even
 * when the action returns validation errors, so visitors would retype
 * everything. Submitting through onSubmit keeps what they typed.
 */
export function useKeepValuesSubmit(formAction: (formData: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Pass the submitter so a clicked button's name/value (e.g. intent=send) is kept.
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const formData = new FormData(event.currentTarget, submitter);
    startTransition(() => formAction(formData));
  };
}
