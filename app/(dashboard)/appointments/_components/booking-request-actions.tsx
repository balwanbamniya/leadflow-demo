"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import {
  type AppointmentFormState,
  confirmBookingRequest,
  declineBookingRequest,
} from "@/actions/appointments";
import { FormField, TextareaField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { toast } from "@/components/ui/toast";

type ResultState = AppointmentFormState & { warning?: string };
const initialState: ResultState = {};

function useResultToast(state: ResultState, success: string, done: () => void) {
  const router = useRouter();
  // biome-ignore lint/correctness/useExhaustiveDependencies: react to a new action result only
  useEffect(() => {
    if (!state.ok) return;
    toast.add(
      state.warning
        ? { title: state.warning, type: "warning" }
        : { title: success, type: "success" },
    );
    done();
    router.refresh();
  }, [state]);
}

/** Confirm (assign, optionally move) or decline an online booking request. */
export function BookingRequestActions({
  appointmentId,
  requestedLabel,
  staff,
  currentUserId,
}: {
  appointmentId: string;
  /** e.g. "Fri 24 Oct, 11:00 am" — shown in the dialogs. */
  requestedLabel: string;
  staff: { id: string; name: string }[];
  currentUserId: string;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [confirmState, confirmAction, confirming] = useActionState(
    confirmBookingRequest,
    initialState,
  );
  const [declineState, declineAction, declining] = useActionState(
    declineBookingRequest,
    initialState,
  );
  useResultToast(confirmState, "Booking confirmed — invite sent", () =>
    setConfirmOpen(false),
  );
  useResultToast(declineState, "Request declined", () => setDeclineOpen(false));

  return (
    <div className="flex flex-wrap gap-2">
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogTrigger render={<Button size="sm">Confirm</Button>} />
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm booking</DialogTitle>
            <DialogDescription>
              Requested for {requestedLabel}. The customer gets a confirmation
              with a calendar invite.
            </DialogDescription>
          </DialogHeader>
          <form action={confirmAction} className="space-y-4">
            <input type="hidden" name="id" value={appointmentId} />
            <div className="space-y-2">
              <Label htmlFor={`staff-${appointmentId}`}>Who's doing it</Label>
              <NativeSelect
                id={`staff-${appointmentId}`}
                name="staffId"
                defaultValue={currentUserId}
                className="w-full"
              >
                {staff.map((member) => (
                  <NativeSelectOption key={member.id} value={member.id}>
                    {member.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            <FormField
              id="startTime"
              label="Different time? (optional)"
              type="datetime-local"
              hint="Leave empty to confirm the requested time."
              error={confirmState.errors?.startTime?.[0]}
            />
            {confirmState.errors?.id && (
              <p className="text-sm text-destructive">
                {confirmState.errors.id[0]}
              </p>
            )}
            <DialogFooter>
              <Button type="submit" disabled={confirming}>
                {confirming ? "Confirming…" : "Confirm booking"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={declineOpen} onOpenChange={setDeclineOpen}>
        <DialogTrigger
          render={
            <Button size="sm" variant="ghost">
              Decline
            </Button>
          }
        />
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Decline request</DialogTitle>
            <DialogDescription>
              The slot frees up and the customer is told by email.
            </DialogDescription>
          </DialogHeader>
          <form action={declineAction} className="space-y-4">
            <input type="hidden" name="id" value={appointmentId} />
            <TextareaField
              id="reason"
              label="Message to the customer (optional)"
              rows={3}
              placeholder="e.g. We're fully booked that day — could you do Tuesday?"
            />
            <DialogFooter>
              <Button type="submit" variant="destructive" disabled={declining}>
                {declining ? "Declining…" : "Decline request"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
