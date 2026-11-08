"use client";

import { useRouter } from "next/navigation";
import { type ComponentProps, useActionState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { ActionState } from "@/lib/action-state";

const initialState: ActionState = {};

type ButtonProps = ComponentProps<typeof Button>;

export function MutationForm({
  action,
  label,
  successMessage,
  variant = "outline",
  size = "sm",
  className,
}: {
  action: (prevState: ActionState, formData: FormData) => Promise<ActionState>;
  label: string;
  successMessage: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
}) {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(action, initialState);

  // biome-ignore lint/correctness/useExhaustiveDependencies: only react to a new action result, not to every render of successMessage/router
  useEffect(() => {
    if (state.ok) {
      toast.add(
        state.warning
          ? { title: state.warning, type: "warning" }
          : { title: successMessage, type: "success" },
      );
      router.refresh();
    } else if (state.error) {
      toast.add({ title: state.error, type: "error" });
    }
  }, [state]);

  return (
    <form action={formAction}>
      <Button
        type="submit"
        variant={variant}
        size={size}
        disabled={isPending}
        className={className}
      >
        {label}
      </Button>
    </form>
  );
}
