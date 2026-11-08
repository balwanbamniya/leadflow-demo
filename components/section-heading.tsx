import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Tracked small-caps heading with a lozenge mark and a trailing hairline. */
export function SectionHeading({
  children,
  actions,
  as: Tag = "h2",
  className,
}: {
  children: ReactNode;
  actions?: ReactNode;
  as?: "h2" | "h3";
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <Tag className="flex shrink-0 items-center gap-2 eyebrow text-foreground">
        <span className="size-1.5 rotate-45 bg-ornament" aria-hidden="true" />
        {children}
      </Tag>
      <span className="h-px flex-1 bg-hairline" aria-hidden="true" />
      {actions}
    </div>
  );
}
