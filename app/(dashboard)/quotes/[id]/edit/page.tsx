import { eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { db } from "@/db";
import { quoteItems } from "@/db/schema";
import { getActiveServices, getBusinessSettings } from "@/lib/business";
import { parseId, requireStaff } from "@/lib/dal";
import { effectiveTaxRate } from "@/lib/document-tax";
import { findScopedQuote } from "@/lib/permissions";
import { getCustomerOptions } from "@/lib/queries/customer-options";
import { QuoteForm } from "../../_components/quote-form";

/** Drafts only; a sent quote is what the customer saw, so it stays as sent. */
export default async function EditQuotePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireStaff();
  const id = parseId((await params).id);
  const quote = await findScopedQuote(user, id);
  if (!quote) notFound();
  if (quote.status !== "draft") redirect(`/quotes/${id}`);

  const [items, customerRows, settings, catalog] = await Promise.all([
    db.select().from(quoteItems).where(eq(quoteItems.quoteId, id)),
    getCustomerOptions(user),
    getBusinessSettings(),
    getActiveServices(),
  ]);

  return (
    <div className="space-y-10">
      <PageHeader
        back={{ href: `/quotes/${id}`, label: "Back to quote" }}
        eyebrow="Draft"
        title={`Edit ${quote.quoteNumber}`}
      />
      <QuoteForm
        quoteId={quote.id}
        customers={customerRows}
        catalog={catalog.map(({ id, name, priceFrom }) => ({
          id,
          name,
          priceFrom,
        }))}
        currency={quote.currency}
        taxLabel={settings.taxLabel}
        defaultTaxRate={effectiveTaxRate(quote.subtotal, quote.tax)}
        defaultValidUntil={quote.validUntil ?? ""}
        initialCustomerId={quote.customerId}
        initialItems={items.map((item) => ({
          description: item.description,
          quantity: item.quantity,
          unitPrice: Number(item.unitPrice),
        }))}
        initialNotes={quote.notes ?? undefined}
      />
    </div>
  );
}
