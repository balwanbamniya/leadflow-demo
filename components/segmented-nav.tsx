import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export type SegmentedNavItem = {
  label: string;
  href: ComponentProps<typeof Link>["href"];
  active: boolean;
  icon?: LucideIcon;
};

const segmentClass =
  "inline-flex h-8 items-center gap-1.5 px-3 text-xs font-semibold tracking-[0.08em] uppercase rounded-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Swiss segmented control made of links, e.g. for switching views or months. */
export function SegmentedNav({
  label,
  items,
  className,
}: {
  label: string;
  items: SegmentedNavItem[];
  className?: string;
}) {
  return (
    <nav
      aria-label={label}
      className={cn(
        "inline-flex gap-1 p-1 rounded-md border border-border bg-card",
        className,
      )}
    >
      {items.map((item) => (
        <Link
          key={item.label}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={cn(
            segmentClass,
            item.active
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
          )}
        >
          {item.icon && <item.icon className="size-3.5" aria-hidden="true" />}
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
