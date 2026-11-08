"use client";

import { useEffect } from "react";
import { FiligreeDivider } from "@/components/ornament/filigree-divider";
import { Button } from "@/components/ui/button";

export function ErrorFallback({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-md flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <p
        className="font-nouveau text-5xl italic text-destructive"
        aria-hidden="true"
      >
        Errata
      </p>
      <FiligreeDivider className="w-48" />
      <div className="space-y-1">
        <p className="font-display text-base font-semibold text-foreground">
          Something went wrong.
        </p>
        <p className="text-sm text-muted-foreground">
          Please try again, or come back later if the problem persists.
        </p>
      </div>
      <Button size="sm" onClick={() => retry()}>
        Try again
      </Button>
    </div>
  );
}
