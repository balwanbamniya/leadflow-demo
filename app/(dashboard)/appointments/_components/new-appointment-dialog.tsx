"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  type AppointmentFormState,
  createAppointment,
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
import { toast } from "@/components/ui/toast";
import {
  AppointmentFormFields,
  type ServiceOption,
} from "./appointment-form-fields";

const initialState: AppointmentFormState = {};

export function NewAppointmentDialog({
  customers,
  staff,
  services,
}: {
  customers: { id: string; name: string }[];
  staff: { id: string; name: string }[];
  services: ServiceOption[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, isPending] = useActionState(
    createAppointment,
    initialState,
  );

  useEffect(() => {
    if (state.ok) {
      toast.add(
        state.warning
          ? { title: state.warning, type: "warning" }
          : { title: "Appointment created", type: "success" },
      );
      formRef.current?.reset();
      setOpen(false);
      router.refresh();
    }
  }, [state, router]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button>New appointment</Button>} />
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New appointment</DialogTitle>
        </DialogHeader>
        <form ref={formRef} action={formAction} className="space-y-4">
          <AppointmentFormFields
            errors={state.errors}
            customers={customers}
            staff={staff}
            services={services}
          />
          <DialogFooter>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Creating…" : "Create appointment"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
