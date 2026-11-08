import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { LilyStem } from "@/components/ornament/botanical";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type EmptyStateAction =
  | { label: string; href: string }
  | { label: string; onClick: () => void };

export type EmptyStateProps = {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: EmptyStateAction;
  className?: string;
};

const archWindowClass =
  "relative flex h-28 w-20 items-end justify-center overflow-hidden arch rounded-b-sm bg-accent ring-1 ring-border/60";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-4 px-4 py-14 text-center",
        className,
      )}
    >
      <div className={archWindowClass}>
        <LilyStem className="h-24 w-auto" />
      </div>
      <div className="space-y-1.5">
        <p className="flex items-center justify-center gap-2 font-display text-base font-semibold text-foreground">
          {Icon && <Icon className="size-4 text-ornament" aria-hidden="true" />}
          {title}
        </p>
        {description && (
          <p className="max-w-sm text-sm text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {action &&
        ("href" in action ? (
          <Button
            size="sm"
            nativeButton={false}
            render={<Link href={action.href}>{action.label}</Link>}
          />
        ) : (
          <Button size="sm" onClick={action.onClick}>
            {action.label}
          </Button>
        ))}
    </div>
  );
}
