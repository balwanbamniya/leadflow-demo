"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";
import { addNote, type CreateLeadState } from "@/actions/leads";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";

const initialState: CreateLeadState = {};

export function NoteForm({
  target,
}: {
  target: { leadId?: string; customerId?: string };
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, isPending] = useActionState(
    addNote.bind(null, target),
    initialState,
  );

  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      router.refresh();
    } else if (state.errors?.body) {
      toast.add({ title: state.errors.body[0], type: "error" });
    }
  }, [state, router]);

  return (
    <form ref={formRef} action={formAction} className="space-y-2">
      <Textarea
        name="body"
        rows={2}
        aria-label="New note"
        placeholder="Add a note for the team…"
        required
      />
      <Button type="submit" size="sm" variant="outline" disabled={isPending}>
        {isPending ? "Saving…" : "Add note"}
      </Button>
    </form>
  );
}
