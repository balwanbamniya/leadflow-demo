import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

const rowClass = "flex items-baseline justify-between gap-6 py-2";
const termClass = "text-muted-foreground";
const figureClass = "tabular text-foreground";

const totalRowClass =
  "flex items-baseline justify-between gap-6 mt-1 pt-3 pb-2 border-t-[3px] border-double border-foreground";

const totalFigureClass =
  "font-display text-2xl font-bold tracking-tight tabular text-foreground";

function toNumber(value: string | number) {
  const parsed = typeof value === "string" ? Number.parseFloat(value) : value;
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Totals ledger: subtotal, tax at its effective rate, the grand total over a
 * double rule, then payments and the balance still due.
 */
export function CalculationMatrix({
  subtotal,
  tax,
  total,
  paid,
  currency = "INR",
  taxLabel = "Tax",
  className,
}: {
  subtotal: string | number;
  tax: string | number;
  total: string | number;
  /** Omit for quotes and drafts; the paid/balance rows are then hidden. */
  paid?: string | number;
  currency?: string;
  /** e.g. "GST" or "VAT", from business settings. */
  taxLabel?: string;
  className?: string;
}) {
  const money = (value: string | number | undefined) =>
    formatMoney(value, currency);
  const sub = toNumber(subtotal);
  const taxAmount = toNumber(tax);
  const rate = sub > 0 ? (taxAmount / sub) * 100 : 0;
  const balance = paid === undefined ? null : toNumber(total) - toNumber(paid);

  return (
    <dl className={cn("w-full text-sm sm:w-80", className)}>
      <div className={cn(rowClass, "border-b border-hairline")}>
        <dt className={termClass}>Subtotal</dt>
        <dd className={figureClass}>{money(sub)}</dd>
      </div>
      <div className={cn(rowClass, "border-b border-hairline")}>
        <dt className={termClass}>
          {taxLabel}{" "}
          <span className="tabular text-xs">
            @ {rate.toFixed(rate % 1 === 0 ? 0 : 2)}%
          </span>
        </dt>
        <dd className={figureClass}>{money(taxAmount)}</dd>
      </div>
      <div className={totalRowClass}>
        <dt className="eyebrow text-foreground">Total</dt>
        <dd className={totalFigureClass}>{money(total)}</dd>
      </div>
      {balance !== null && (
        <>
          <div className={rowClass}>
            <dt className={termClass}>Paid to date</dt>
            <dd className={cn(figureClass, "text-success")}>− {money(paid)}</dd>
          </div>
          <div className={cn(rowClass, "border-t border-foreground/75")}>
            <dt className="font-semibold text-foreground">Balance due</dt>
            <dd className={cn(figureClass, "font-semibold")}>
              {money(Math.max(balance, 0))}
            </dd>
          </div>
        </>
      )}
    </dl>
  );
}
