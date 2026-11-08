import type { ReactNode } from "react";
import { FiligreeDivider } from "@/components/ornament/filigree-divider";
import { Card } from "@/components/ui/card";
import { documentFingerprint } from "@/lib/document-fingerprint";
import { formatDate } from "@/lib/format";
import type { Issuer } from "@/lib/issuer";
import { cn } from "@/lib/utils";
import { CalculationMatrix } from "./calculation-matrix";
import { Letterhead } from "./letterhead";
import { type LineItem, LineItemsTable } from "./line-items-table";
import { VerificationPanel } from "./verification-panel";

const kindTitle = { invoice: "Invoice", quote: "Quotation" } as const;

const metaTermClass = "eyebrow text-muted-foreground";
const metaValueClass = "mt-1 text-sm tabular text-foreground";

export type DocumentData = {
  kind: "invoice" | "quote";
  number: string;
  customerId: string;
  customer: { name: string; email?: string | null } | null;
  createdAt: Date;
  /** Due date for invoices, valid-until for quotes. */
  dateLimit?: string | null;
  items: LineItem[];
  subtotal: string;
  tax: string;
  total: string;
  /** Sum of successful payments; invoices only. */
  paid?: string | number;
  notes?: string | null;
  /** Word engraved on the stamp, e.g. PAID, ISSUED, QUOTED. */
  stamp: string;
  /** ISO code from business settings; defaults to INR. */
  currency?: string;
};

/**
 * The printed document: letterhead, Swiss meta grid, line items, the
 * calculation matrix and the verification panel, on engraved paper.
 */
export function InvoiceDocument({
  doc,
  issuer,
  status,
  aside,
  tone = "default",
}: {
  doc: DocumentData;
  /** The business sending the document; the showcase omits it. */
  issuer?: Issuer;
  status?: ReactNode;
  /** Extra line under the letterhead, e.g. a link to the source quote. */
  aside?: ReactNode;
  tone?: "default" | "alert";
}) {
  const fingerprint = documentFingerprint({
    number: doc.number,
    customerId: doc.customerId,
    createdAt: doc.createdAt,
    subtotal: doc.subtotal,
    tax: doc.tax,
    total: doc.total,
    items: doc.items,
  });

  return (
    <Card
      variant="document"
      className={cn(tone === "alert" && "ring-destructive/40")}
    >
      <div className="space-y-10 px-(--card-spacing)">
        <header className="flex flex-wrap items-start justify-between gap-6">
          <Letterhead issuer={issuer} />
          <div className="sm:text-right">
            <p className="font-nouveau text-sm italic text-info">
              {kindTitle[doc.kind]}
            </p>
            <p className="font-display text-3xl font-extrabold tracking-tight tabular whitespace-nowrap text-foreground sm:text-4xl">
              {doc.number}
            </p>
            {status && <div className="mt-2 flex sm:justify-end">{status}</div>}
            {aside && (
              <div className="mt-2 text-sm text-muted-foreground">{aside}</div>
            )}
          </div>
        </header>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-5 pt-6 border-t border-foreground/75 sm:grid-cols-12">
          <div className="col-span-2 sm:col-span-6">
            <dt className={metaTermClass}>Billed to</dt>
            <dd className="mt-1 font-display text-lg font-semibold text-foreground">
              {doc.customer?.name ?? "—"}
            </dd>
            {doc.customer?.email && (
              <dd className="text-sm text-muted-foreground">
                {doc.customer.email}
              </dd>
            )}
          </div>
          <div className="sm:col-span-3">
            <dt className={metaTermClass}>Issued</dt>
            <dd className={metaValueClass}>{formatDate(doc.createdAt)}</dd>
          </div>
          <div className="sm:col-span-3">
            <dt className={metaTermClass}>
              {doc.kind === "invoice" ? "Due" : "Valid until"}
            </dt>
            <dd className={metaValueClass}>{formatDate(doc.dateLimit)}</dd>
          </div>
        </dl>

        <LineItemsTable items={doc.items} currency={doc.currency} />

        <div className="flex flex-col-reverse gap-8 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-sm text-sm text-muted-foreground">
            {doc.notes ? (
              <>
                <p className="eyebrow text-foreground">Notes</p>
                <p className="mt-2 whitespace-pre-line">{doc.notes}</p>
              </>
            ) : null}
          </div>
          <CalculationMatrix
            subtotal={doc.subtotal}
            tax={doc.tax}
            total={doc.total}
            paid={doc.paid}
            currency={doc.currency}
            taxLabel={issuer?.taxLabel}
          />
        </div>

        {issuer?.documentFooter && (
          <div className="pt-6 text-xs text-muted-foreground border-t border-hairline">
            <p className="eyebrow text-foreground">
              Terms &amp; payment details
            </p>
            <p className="mt-2 whitespace-pre-line">{issuer.documentFooter}</p>
          </div>
        )}

        <FiligreeDivider label="Authentication" />

        <VerificationPanel
          fingerprint={fingerprint}
          documentNumber={doc.number}
          issuedAt={doc.createdAt}
          stamp={doc.stamp}
        />
      </div>
    </Card>
  );
}
