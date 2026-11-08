import { and, desc, eq, ne } from "drizzle-orm";
import { PageHeader } from "@/components/page-header";
import { RecordList, RecordRow } from "@/components/record-row";
import { GenericStatusBadge } from "@/components/status-badge";
import { db } from "@/db";
import { quotes } from "@/db/schema";
import { getBusinessSettings } from "@/lib/business";
import { getPortalCustomer } from "@/lib/customer-profile";
import { formatDate, formatMoney } from "@/lib/format";
import { quoteStatusLabels, quoteStatusVariants } from "@/lib/status-maps";

/** Every quote sent to this customer; each opens the page where they accept or decline. */
export default async function CustomerQuotesPage() {
  const [{ customer }, { currency }] = await Promise.all([
    getPortalCustomer(),
    getBusinessSettings(),
  ]);
  const rows = customer
    ? await db
        .select()
        .from(quotes)
        .where(
          and(eq(quotes.customerId, customer.id), ne(quotes.status, "draft")),
        )
        .orderBy(desc(quotes.createdAt))
    : [];

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Client portal"
        title="Quotes"
        description="Review a quote and accept it online — no printing or signing needed."
      />
      <RecordList isEmpty={rows.length === 0} emptyText="No quotes yet.">
        {rows.map((quote) => (
          <RecordRow
            key={quote.id}
            href={`/site/q/${quote.publicToken}`}
            title={`${quote.quoteNumber} · ${formatMoney(quote.total, currency)}`}
            meta={
              quote.status === "sent" && quote.validUntil
                ? `Valid until ${formatDate(quote.validUntil)} — open to accept`
                : `Sent ${formatDate(quote.createdAt)}`
            }
            trailing={
              <GenericStatusBadge
                status={quote.status}
                labels={quoteStatusLabels}
                variants={quoteStatusVariants}
              />
            }
          />
        ))}
      </RecordList>
    </div>
  );
}
