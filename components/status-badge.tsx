import { Badge, type BadgeVariant } from "@/components/ui/badge";
import {
  invoiceStatusLabels,
  invoiceStatusVariants,
  leadStatusLabels,
  leadStatusVariants,
} from "@/lib/status-maps";

export function GenericStatusBadge({
  status,
  labels,
  variants,
}: {
  status: string;
  labels: Record<string, string>;
  variants: Record<string, BadgeVariant>;
}) {
  return (
    <Badge variant={variants[status] ?? "neutral"}>
      {labels[status] ?? status}
    </Badge>
  );
}

export function LeadStatusBadge({ status }: { status: string }) {
  return (
    <GenericStatusBadge
      status={status}
      labels={leadStatusLabels}
      variants={leadStatusVariants}
    />
  );
}

/** Invoice status, plus a "Part paid" chip while some — but not all — of it is paid. */
export function InvoiceStatusBadge({
  status,
  total,
  paid,
}: {
  status: string;
  total: string | number;
  paid?: number;
}) {
  const partPaid =
    (status === "sent" || status === "overdue") &&
    paid !== undefined &&
    paid > 0 &&
    paid < Number(total);
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <GenericStatusBadge
        status={status}
        labels={invoiceStatusLabels}
        variants={invoiceStatusVariants}
      />
      {partPaid && <Badge variant="warning">Part paid</Badge>}
    </span>
  );
}
