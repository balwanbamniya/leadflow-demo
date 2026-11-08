import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type DetailItem = {
  label: string;
  value: ReactNode;
  /** Span the full row, for long values such as messages. */
  wide?: boolean;
};

/** Swiss definition grid: tracked labels over values, ruled by hairlines. */
export function DetailList({
  items,
  className,
}: {
  items: DetailItem[];
  className?: string;
}) {
  return (
    <dl className={cn("grid grid-cols-1 gap-x-8 sm:grid-cols-2", className)}>
      {items.map((item) => (
        <div
          key={item.label}
          className={cn(
            "border-t border-hairline py-3",
            item.wide && "sm:col-span-2",
          )}
        >
          <dt className="eyebrow text-muted-foreground">{item.label}</dt>
          <dd className="mt-1 text-sm break-words text-foreground">
            {item.value ?? "—"}
          </dd>
        </div>
      ))}
    </dl>
  );
}
