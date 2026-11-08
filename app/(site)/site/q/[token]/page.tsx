import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InvoiceDocument } from "@/components/document/invoice-document";
import { PageHeader } from "@/components/page-header";
import { PrintButton } from "@/components/print-button";
import { QuoteResponse } from "@/components/site/quote-response";
import { GenericStatusBadge } from "@/components/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { db } from "@/db";
import { quotes } from "@/db/schema";
import { getBusinessSettings, toIssuer } from "@/lib/business";
import { formatDate, formatDateTime } from "@/lib/format";
import {
  quoteStampWords,
  quoteStatusLabels,
  quoteStatusVariants,
} from "@/lib/status-maps";
import { todayKey } from "@/lib/time";

export const metadata: Metadata = {
  title: "Your quote",
  robots: { index: false, follow: false },
};

/** The emailed quote link: read it, then accept or decline without signing in. */
export default async function PublicQuotePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const [quote, settings] = await Promise.all([
    db.query.quotes.findFirst({
      where: eq(quotes.publicToken, token),
      with: { customer: true, items: true },
    }),
    getBusinessSettings(),
  ]);
  if (!quote || quote.status === "draft") notFound();

  const expired =
    quote.status === "sent" &&
    !!quote.validUntil &&
    quote.validUntil < todayKey();
  const statusBadge = (
    <GenericStatusBadge
      status={expired ? "expired" : quote.status}
      labels={quoteStatusLabels}
      variants={quoteStatusVariants}
    />
  );

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8 px-4 py-12 sm:px-8 print:p-0">
      <PageHeader
        className="print:hidden"
        eyebrow={`Quote for ${quote.customer?.name ?? "you"}`}
        title={quote.quoteNumber}
        meta={statusBadge}
        actions={<PrintButton />}
      />

      {quote.status === "sent" && !expired && (
        <Card variant="arched" className="print:hidden">
          <CardHeader>
            <CardTitle>Happy to go ahead?</CardTitle>
          </CardHeader>
          <CardContent>
            <QuoteResponse token={token} />
          </CardContent>
        </Card>
      )}
      {expired && (
        <p className="rounded-md bg-muted px-4 py-3 text-sm text-muted-foreground print:hidden">
          This quote expired on {formatDate(quote.validUntil)}. Reply to our
          email and we'll send an updated one.
        </p>
      )}
      {quote.status === "accepted" && (
        <p className="rounded-md bg-success/10 px-4 py-3 text-sm text-success">
          Accepted{quote.respondedByName ? ` by ${quote.respondedByName}` : ""}
          {quote.respondedAt ? ` on ${formatDateTime(quote.respondedAt)}` : ""}.
          Thank you — we'll be in touch with next steps.
        </p>
      )}
      {quote.status === "rejected" && (
        <p className="rounded-md bg-muted px-4 py-3 text-sm text-muted-foreground print:hidden">
          You declined this quote
          {quote.respondedAt ? ` on ${formatDateTime(quote.respondedAt)}` : ""}.
        </p>
      )}

      <InvoiceDocument
        status={statusBadge}
        issuer={toIssuer(settings)}
        doc={{
          kind: "quote",
          currency: quote.currency,
          number: quote.quoteNumber,
          customerId: quote.customerId,
          customer: quote.customer,
          createdAt: quote.createdAt,
          dateLimit: quote.validUntil,
          items: quote.items,
          subtotal: quote.subtotal,
          tax: quote.tax,
          total: quote.total,
          notes: quote.notes,
          stamp: quoteStampWords[quote.status] ?? "Quoted",
        }}
      />
    </div>
  );
}
