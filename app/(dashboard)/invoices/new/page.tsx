import { PageHeader } from "@/components/page-header";
import { getActiveServices, getBusinessSettings } from "@/lib/business";
import { requireOwner } from "@/lib/dal";
import { getCustomerOptions } from "@/lib/queries/customer-options";
import { addDaysToKey, todayKey } from "@/lib/time";
import { InvoiceForm } from "../_components/invoice-form";

/** Blank invoices only — invoices from a quote go through "Convert to invoice", which links the two. */
export default async function NewInvoicePage() {
  const user = await requireOwner();
  const [customerRows, settings, catalog] = await Promise.all([
    getCustomerOptions(user),
    getBusinessSettings(),
    getActiveServices(),
  ]);

  return (
    <div className="space-y-10">
      <PageHeader
        back={{ href: "/invoices", label: "Back to invoices" }}
        eyebrow="Draft"
        title="New invoice"
      />
      <InvoiceForm
        customers={customerRows}
        catalog={catalog.map(({ id, name, priceFrom }) => ({
          id,
          name,
          priceFrom,
        }))}
        currency={settings.currency}
        taxLabel={settings.taxLabel}
        defaultDueDate={addDaysToKey(todayKey(), settings.paymentTermsDays)}
        initialTaxRate={Number(settings.defaultTaxRate)}
      />
    </div>
  );
}
