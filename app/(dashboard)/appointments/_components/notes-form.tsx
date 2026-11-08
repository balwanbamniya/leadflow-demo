"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import {
  type AppointmentFormState,
  saveAppointmentNotes,
} from "@/actions/appointments";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";

const initialState: AppointmentFormState = {};

export function NotesForm({
  appointmentId,
  notes,
}: {
  appointmentId: string;
  notes: string | null;
}) {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(
    saveAppointmentNotes,
    initialState,
  );

  useEffect(() => {
    if (state.ok) {
      toast.add({ title: "Notes saved", type: "success" });
      router.refresh();
    }
  }, [state.ok, router]);

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="id" value={appointmentId} />
      <Textarea name="notes" rows={3} defaultValue={notes ?? ""} />
      <Button type="submit" disabled={isPending} size="sm">
        {isPending ? "Saving…" : "Save notes"}
      </Button>
    </form>
  );
}
