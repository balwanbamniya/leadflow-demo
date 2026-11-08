import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";

const figureClass =
  "mt-4 font-display text-4xl leading-none font-bold tracking-tight tabular text-foreground sm:text-[2.75rem]";

/** KPI tile: tracked label, a large tabular figure, and a Nouveau numeral. */
export function StatCard({
  label,
  value,
  hint,
  index,
  arched = false,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  index?: number;
  arched?: boolean;
  className?: string;
}) {
  return (
    <Card variant={arched ? "arched" : "default"} className={className}>
      <CardContent>
        <div className="flex items-baseline justify-between gap-3">
          <p className="eyebrow text-muted-foreground">{label}</p>
          {index !== undefined && (
            <span
              className="font-nouveau text-sm italic text-ornament"
              aria-hidden="true"
            >
              {String(index).padStart(2, "0")}
            </span>
          )}
        </div>
        <p className={figureClass}>{value}</p>
        {hint && <p className="mt-3 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}
