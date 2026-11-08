import Link from "next/link";
import { RecordList, RecordRow } from "@/components/record-row";
import { GenericStatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate, formatMoney } from "@/lib/format";
import {
  paymentMethodLabels,
  paymentStatusLabels,
  paymentStatusVariants,
} from "@/lib/status-maps";

type HistoryPayment = {
  id: string;
  amount: string;
  currency: string;
  status: string;
  method: string;
  reference: string | null;
  razorpayPaymentId: string | null;
  paidAt: Date | null;
  createdAt: Date;
};

/** What the customer has paid on one invoice (and any refunds), with a link to the printable receipt. */
export function PaymentHistoryCard({
  payments,
  receiptHref,
}: {
  payments: HistoryPayment[];
  receiptHref: string;
}) {
  const rows = payments.filter(
    (payment) => payment.status === "captured" || payment.status === "refunded",
  );
  if (rows.length === 0) return null;
  const hasReceipt = rows.some((payment) => payment.status === "captured");

  return (
    <Card className="print:hidden">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <CardTitle>Payments</CardTitle>
        {hasReceipt && (
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href={receiptHref} />}
          >
            View receipt
          </Button>
        )}
      </CardHeader>
      <CardContent>
        <RecordList isEmpty={false} emptyText="">
          {rows.map((payment) => (
            <RecordRow
              key={payment.id}
              title={formatMoney(payment.amount, payment.currency)}
              meta={[
                formatDate(payment.paidAt ?? payment.createdAt),
                paymentMethodLabels[payment.method] ?? payment.method,
                payment.reference ?? payment.razorpayPaymentId,
              ]
                .filter(Boolean)
                .join(" · ")}
              trailing={
                <GenericStatusBadge
                  status={payment.status}
                  labels={paymentStatusLabels}
                  variants={paymentStatusVariants}
                />
              }
            />
          ))}
        </RecordList>
      </CardContent>
    </Card>
  );
}
