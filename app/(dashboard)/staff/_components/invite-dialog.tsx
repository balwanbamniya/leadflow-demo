"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { inviteTeamMember } from "@/actions/staff";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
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
import type { FormState } from "@/lib/action-state";

const initialState: FormState = {};

export function InviteDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, formAction, isPending] = useActionState(
    inviteTeamMember,
    initialState,
  );

  useEffect(() => {
    if (state.ok) {
      toast.add({
        title: "Invitation sent",
        description: "They'll get an email with a link to set a password.",
        type: "success",
      });
      setOpen(false);
      router.refresh();
    }
  }, [state, router]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button>Invite team member</Button>} />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite a team member</DialogTitle>
        </DialogHeader>
        <form action={formAction} className="space-y-4">
          <FormField
            id="name"
            label="Name"
            required
            error={state.errors?.name?.[0]}
          />
          <FormField
            id="email"
            label="Email"
            type="email"
            required
            error={state.errors?.email?.[0]}
          />
          <div className="space-y-2">
            <Label htmlFor="role">Role</Label>
            <NativeSelect
              id="role"
              name="role"
              defaultValue="staff"
              className="w-full"
            >
              <NativeSelectOption value="staff">
                Staff — works their own leads, jobs and quotes
              </NativeSelectOption>
              <NativeSelectOption value="owner">
                Owner — everything, including billing and settings
              </NativeSelectOption>
            </NativeSelect>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Sending…" : "Send invitation"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
