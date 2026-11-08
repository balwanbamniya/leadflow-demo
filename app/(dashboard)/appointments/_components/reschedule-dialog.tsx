"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import {
  type AppointmentFormState,
  rescheduleAppointment,
} from "@/actions/appointments";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { toBusinessInputValue } from "@/lib/time";

const initialState: AppointmentFormState = {};

export function RescheduleDialog({
  appointmentId,
  startTime,
  endTime,
}: {
  appointmentId: string;
  startTime: Date;
  endTime: Date;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, formAction, isPending] = useActionState(
    rescheduleAppointment,
    initialState,
  );

  useEffect(() => {
    if (state.ok) {
      toast.add(
        state.warning
          ? { title: state.warning, type: "warning" }
          : { title: "Appointment rescheduled", type: "success" },
      );
      setOpen(false);
      router.refresh();
    }
  }, [state, router]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="outline" className="w-full">
            Reschedule
          </Button>
        }
      />
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Reschedule appointment</DialogTitle>
        </DialogHeader>
        <form
          key={`${startTime.getTime()}-${endTime.getTime()}`}
          action={formAction}
          className="space-y-4"
        >
          <input type="hidden" name="id" value={appointmentId} />
          {state.errors?.id && (
            <p role="alert" className="text-sm text-destructive">
              {state.errors.id[0]}
            </p>
          )}
          <div>
            <Label htmlFor="startTime">Start</Label>
            <Input
              id="startTime"
              name="startTime"
              type="datetime-local"
              defaultValue={toBusinessInputValue(startTime)}
              required
              className="mt-1"
            />
            {state.errors?.startTime && (
              <p className="mt-1 text-xs text-destructive">
                {state.errors.startTime[0]}
              </p>
            )}
          </div>
          <div>
            <Label htmlFor="endTime">End</Label>
            <Input
              id="endTime"
              name="endTime"
              type="datetime-local"
              defaultValue={toBusinessInputValue(endTime)}
              required
              className="mt-1"
            />
            {state.errors?.endTime && (
              <p className="mt-1 text-xs text-destructive">
                {state.errors.endTime[0]}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
