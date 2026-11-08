import type { Metadata } from "next";
import Link from "next/link";
import { FiligreeDivider } from "@/components/ornament/filigree-divider";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found — LeadFlow" };

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-4 px-4 py-24 text-center">
      <p className="font-nouveau text-6xl italic text-info" aria-hidden="true">
        404
      </p>
      <FiligreeDivider className="w-48" />
      <div className="space-y-1">
        <h1 className="font-display text-xl font-semibold text-foreground">
          We couldn&apos;t find that page
        </h1>
        <p className="text-sm text-muted-foreground">
          The link may be out of date, or the record may have been removed.
        </p>
      </div>
      <Button nativeButton={false} render={<Link href="/" />}>
        Back to home
      </Button>
    </main>
  );
}
