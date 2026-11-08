import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";

/** Swiss settings row: a 4-column caption beside an 8-column panel. */
export function SettingsSection({
  numeral,
  title,
  description,
  children,
}: {
  numeral: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="grid-swiss border-t border-foreground/75 pt-6">
      <div className="col-span-12 lg:col-span-4">
        <p className="font-nouveau text-sm italic text-info">{numeral}</p>
        <h2 className="mt-1 font-display text-xl font-bold tracking-tight">
          {title}
        </h2>
        <p className="mt-2 max-w-xs text-sm text-muted-foreground">
          {description}
        </p>
      </div>
      <Card className="col-span-12 lg:col-span-8">
        <CardContent>{children}</CardContent>
      </Card>
    </section>
  );
}
