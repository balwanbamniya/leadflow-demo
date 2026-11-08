"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { updatePortalProfile } from "@/actions/customer-portal";
import { FormField, SwitchField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { FormState } from "@/lib/action-state";

const initialState: FormState = {};

export function PortalProfileForm({
  values,
  businessName,
}: {
  values: {
    name: string;
    email: string;
    phone: string | null;
    emailNotifications: boolean;
    whatsappOptIn: boolean;
  };
  businessName: string;
}) {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(
    updatePortalProfile,
    initialState,
  );

  useEffect(() => {
    if (state.ok) {
      toast.add({ title: "Details saved", type: "success" });
      router.refresh();
    } else if (state.error) {
      toast.add({ title: state.error, type: "error" });
    }
  }, [state, router]);

  return (
    <form action={formAction} className="space-y-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField
          id="name"
          label="Name"
          defaultValue={values.name}
          required
          error={state.errors?.name?.[0]}
        />
        <FormField
          id="email"
          label="Email"
          value={values.email}
          readOnly
          disabled
          hint="Contact us to change the address you sign in with."
        />
        <FormField
          id="phone"
          label="Phone / WhatsApp"
          type="tel"
          hint="With country code, e.g. +91 98765 43210."
          defaultValue={values.phone ?? ""}
          error={state.errors?.phone?.[0]}
        />
      </div>
      <div className="space-y-4">
        <SwitchField
          id="emailNotifications"
          label="Email updates"
          hint="Booking confirmations, reminders, quotes and invoices."
          defaultChecked={values.emailNotifications}
        />
        <SwitchField
          id="whatsappOptIn"
          label={`WhatsApp messages from ${businessName}`}
          hint="Reminders and updates on WhatsApp. Reply STOP any time."
          defaultChecked={values.whatsappOptIn}
        />
      </div>
      <Button type="submit" disabled={isPending}>
        {isPending ? "Saving…" : "Save details"}
      </Button>
    </form>
  );
}
