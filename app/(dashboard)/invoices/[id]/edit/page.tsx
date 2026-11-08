import { eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { db } from "@/db";
import { invoices } from "@/db/schema";
import { getActiveServices, getBusinessSettings } from "@/lib/business";
import { parseId, requireOwner } from "@/lib/dal";
import { effectiveTaxRate } from "@/lib/document-tax";
import { getCustomerOptions } from "@/lib/queries/customer-options";
import { InvoiceForm } from "../../_components/invoice-form";

/** Drafts only — once sent, an invoice is a record to void and re-issue, not edit. */
export default async function EditInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireOwner();
  const id = parseId((await params).id);
  const [invoice, customerRows, settings, catalog] = await Promise.all([
    db.query.invoices.findFirst({
      where: eq(invoices.id, id),
      with: { items: true },
    }),
    getCustomerOptions(user),
    getBusinessSettings(),
    getActiveServices(),
  ]);
  if (!invoice) notFound();
  if (invoice.status !== "draft") redirect(`/invoices/${id}`);

  return (
    <div className="space-y-10">
      <PageHeader
        back={{ href: `/invoices/${id}`, label: "Back to invoice" }}
        eyebrow="Draft"
        title={`Edit ${invoice.invoiceNumber}`}
      />
      <InvoiceForm
        invoiceId={invoice.id}
        customers={customerRows}
        catalog={catalog.map(({ id, name, priceFrom }) => ({
          id,
          name,
          priceFrom,
        }))}
        currency={invoice.currency}
        taxLabel={settings.taxLabel}
        defaultDueDate={invoice.dueDate ?? ""}
        initialCustomerId={invoice.customerId}
        initialItems={invoice.items.map((item) => ({
          description: item.description,
          quantity: item.quantity,
          unitPrice: Number(item.unitPrice),
        }))}
        initialTaxRate={effectiveTaxRate(invoice.subtotal, invoice.tax)}
        initialNotes={invoice.notes ?? undefined}
      />
    </div>
  );
}
