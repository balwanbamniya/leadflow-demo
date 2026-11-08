"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { toast } from "@/components/ui/toast";
import type { FormState } from "@/lib/action-state";

/** Toasts a settings form's result and refreshes the page on success. */
export function useSaveFeedback(state: FormState, successMessage: string) {
  const router = useRouter();

  // biome-ignore lint/correctness/useExhaustiveDependencies: react to a new action result only
  useEffect(() => {
    if (state.ok) {
      toast.add({ title: successMessage, type: "success" });
      router.refresh();
    } else if (state.error) {
      toast.add({ title: state.error, type: "error" });
    }
  }, [state]);
}
