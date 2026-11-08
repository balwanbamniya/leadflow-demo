import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

const leadCardClass = [
  "group/lead relative block",
  "px-4 pt-5 pb-3.5",
  "text-sm",
  "rounded-t-[1.5rem] rounded-b-sm bg-card ring-1 ring-border/70 shadow-[0_1px_0_var(--hairline)]",
  "before:pointer-events-none before:absolute before:inset-x-2 before:top-1.5 before:h-6 before:rounded-t-[1.1rem] before:border before:border-b-0 before:border-hairline before:content-['']",
  "transition-[box-shadow,transform] hover:-translate-y-0.5 hover:ring-primary/40 hover:shadow-[0_14px_28px_-18px_var(--primary)]",
  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
].join(" ");

/** A lead as an arched card: name, company line, optional status chip. */
export function LeadCard({
  name,
  subtitle,
  status,
  className,
  ...props
}: Omit<ComponentProps<typeof Link>, "children"> & {
  name: string;
  subtitle?: string | null;
  status?: ReactNode;
}) {
  return (
    <Link className={cn(leadCardClass, className)} {...props}>
      <p className="font-medium text-foreground group-hover/lead:text-link">
        {name}
      </p>
      {subtitle && (
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {subtitle}
        </p>
      )}
      {status && <div className="mt-3">{status}</div>}
    </Link>
  );
}
