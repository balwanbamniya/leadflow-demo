import { ClockIcon } from "lucide-react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { formatMoney } from "@/lib/format";

export function servicePrice(priceFrom: string | null, currency: string) {
  if (priceFrom === null) return "Price on request";
  if (Number(priceFrom) === 0) return "Free";
  return `From ${formatMoney(priceFrom, currency)}`;
}

/** A catalog entry on the public site: what it is, how long, roughly what it costs. */
export function ServiceCard({
  service,
  currency,
}: {
  service: {
    slug: string;
    name: string;
    description: string | null;
    durationMinutes: number;
    priceFrom: string | null;
  };
  currency: string;
}) {
  return (
    <Link
      href={`/site/services/${service.slug}`}
      className="group block rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <Card className="h-full transition-transform group-hover:-translate-y-0.5">
        <CardContent className="flex h-full flex-col gap-3">
          <p className="font-display text-lg font-bold tracking-tight">
            {service.name}
          </p>
          {service.description && (
            <p className="flex-1 text-sm text-muted-foreground">
              {service.description}
            </p>
          )}
          <div className="flex items-center justify-between text-sm">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <ClockIcon className="size-3.5" aria-hidden="true" />
              {service.durationMinutes} min
            </span>
            <span className="font-medium">
              {servicePrice(service.priceFrom, currency)}
            </span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
