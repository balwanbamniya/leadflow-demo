import { Card } from "@/components/ui/card";
import { formatDate, formatMoney } from "@/lib/format";
import type { Issuer } from "@/lib/issuer";
import { paymentMethodLabels } from "@/lib/status-maps";
import { cn } from "@/lib/utils";
import { Letterhead } from "./letterhead";

const metaTermClass = "eyebrow text-muted-foreground";
const metaValueClass = "mt-1 text-sm tabular text-foreground";
const cellClass = "py-3 pr-4 align-top";
const totalRowClass =
  "flex items-baseline justify-between gap-6 py-1.5 text-sm tabular";

export type ReceiptPayment = {
  id: string;
  amount: string;
  method: string;
  reference: string | null;
  razorpayPaymentId: string | null;
  paidAt: Date | null;
  createdAt: Date;
};

/** A printable payment receipt: every payment received against one invoice. */
export function ReceiptDocument({
  issuer,
  invoiceNumber,
  customer,
  currency,
  total,
  payments,
}: {
  issuer: Issuer;
  invoiceNumber: string;
  customer: { name: string; email?: string | null } | null;
  currency: string;
  total: string;
  payments: ReceiptPayment[];
}) {
  const received = payments.reduce((sum, row) => sum + Number(row.amount), 0);
  const balance = Math.max(0, Number(total) - received);
  const latest = payments.at(-1);

  return (
    <Card variant="document">
      <div className="space-y-10 px-(--card-spacing)">
        <header className="flex flex-wrap items-start justify-between gap-6">
          <Letterhead issuer={issuer} />
          <div className="sm:text-right">
            <p className="font-nouveau text-sm italic text-info">
              Payment receipt
            </p>
            <p className="font-display text-3xl font-extrabold tracking-tight tabular whitespace-nowrap text-foreground sm:text-4xl">
              {invoiceNumber}
            </p>
          </div>
        </header>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-t border-foreground/75 pt-6 sm:grid-cols-12">
          <div className="col-span-2 sm:col-span-6">
            <dt className={metaTermClass}>Received from</dt>
            <dd className="mt-1 font-display text-lg font-semibold text-foreground">
              {customer?.name ?? "—"}
            </dd>
            {customer?.email && (
              <dd className="text-sm text-muted-foreground">
                {customer.email}
              </dd>
            )}
          </div>
          <div className="sm:col-span-3">
            <dt className={metaTermClass}>Invoice total</dt>
            <dd className={metaValueClass}>{formatMoney(total, currency)}</dd>
          </div>
          <div className="sm:col-span-3">
            <dt className={metaTermClass}>Last payment</dt>
            <dd className={metaValueClass}>
              {formatDate(latest?.paidAt ?? latest?.createdAt)}
            </dd>
          </div>
        </dl>

        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-foreground/75 text-left">
              <th scope="col" className={cn(cellClass, metaTermClass)}>
                Date
              </th>
              <th scope="col" className={cn(cellClass, metaTermClass)}>
                Method
              </th>
              <th scope="col" className={cn(cellClass, metaTermClass)}>
                Reference
              </th>
              <th
                scope="col"
                className={cn(cellClass, metaTermClass, "pr-0 text-right")}
              >
                Amount
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {payments.map((payment) => (
              <tr key={payment.id}>
                <td className={cn(cellClass, "whitespace-nowrap tabular")}>
                  {formatDate(payment.paidAt ?? payment.createdAt)}
                </td>
                <td className={cellClass}>
                  {paymentMethodLabels[payment.method] ?? payment.method}
                </td>
                <td
                  className={cn(
                    cellClass,
                    "font-mono text-xs break-all text-muted-foreground",
                  )}
                >
                  {payment.reference ?? payment.razorpayPaymentId ?? "—"}
                </td>
                <td
                  className={cn(
                    cellClass,
                    "pr-0 text-right font-medium tabular",
                  )}
                >
                  {formatMoney(payment.amount, currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="ml-auto w-full max-w-xs border-t border-foreground/75 pt-3">
          <p className={totalRowClass}>
            <span className="text-muted-foreground">Received</span>
            <span className="font-display text-lg font-bold">
              {formatMoney(received, currency)}
            </span>
          </p>
          <p className={totalRowClass}>
            <span className="text-muted-foreground">Balance due</span>
            <span>
              {balance > 0.004
                ? formatMoney(balance, currency)
                : "Nil — paid in full"}
            </span>
          </p>
        </div>

        <p className="border-t border-hairline pt-6 text-xs text-muted-foreground">
          Thank you for your payment. This receipt was generated electronically
          by {issuer.name} and needs no signature.
        </p>
      </div>
    </Card>
  );
}
