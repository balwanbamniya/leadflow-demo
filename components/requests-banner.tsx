import { InboxIcon } from "lucide-react";
import Link from "next/link";

/** Nudge on the dashboard while online booking requests wait for a decision. */
export function RequestsBanner({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <Link
      href="/appointments?view=requests"
      className="flex items-center gap-3 rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <InboxIcon className="size-4 shrink-0" aria-hidden="true" />
      {count === 1
        ? "1 booking request is waiting for confirmation"
        : `${count} booking requests are waiting for confirmation`}
      <span className="ml-auto eyebrow">Review</span>
    </Link>
  );
}
