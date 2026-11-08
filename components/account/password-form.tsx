"use client";

import { useActionState, useEffect, useRef } from "react";
import { changePassword, type PasswordFormState } from "@/actions/account";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";

const initialState: PasswordFormState = {};

export function PasswordForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, isPending] = useActionState(
    changePassword,
    initialState,
  );

  useEffect(() => {
    if (state.ok) {
      toast.add({ title: "Password updated", type: "success" });
      formRef.current?.reset();
    } else if (state.error) {
      toast.add({ title: state.error, type: "error" });
    }
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className="space-y-4">
      <div>
        <Label htmlFor="currentPassword">Current password</Label>
        <Input
          id="currentPassword"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          className="mt-1"
        />
        {state.errors?.currentPassword && (
          <p className="mt-1 text-sm text-destructive">
            {state.errors.currentPassword[0]}
          </p>
        )}
      </div>

      <div>
        <Label htmlFor="newPassword">New password</Label>
        <Input
          id="newPassword"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          className="mt-1"
        />
        {state.errors?.newPassword && (
          <p className="mt-1 text-sm text-destructive">
            {state.errors.newPassword[0]}
          </p>
        )}
      </div>

      <div>
        <Label htmlFor="confirmPassword">Confirm new password</Label>
        <Input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          className="mt-1"
        />
        {state.errors?.confirmPassword && (
          <p className="mt-1 text-sm text-destructive">
            {state.errors.confirmPassword[0]}
          </p>
        )}
      </div>

      <Button type="submit" disabled={isPending}>
        {isPending ? "Updating…" : "Update password"}
      </Button>
    </form>
  );
}
