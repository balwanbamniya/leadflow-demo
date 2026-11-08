import { z } from "zod";
import { PageHeader } from "@/components/page-header";
import { getActiveServices, getBusinessSettings } from "@/lib/business";
import { requireStaff } from "@/lib/dal";
import { getCustomerOptions } from "@/lib/queries/customer-options";
import { addDaysToKey, todayKey } from "@/lib/time";
import { QuoteForm } from "../_components/quote-form";

export default async function NewQuotePage({
  searchParams,
}: {
  searchParams: Promise<{ customerId?: string }>;
}) {
  const user = await requireStaff();
  // Prefilled from "Create quote" in the inbox or on a customer page.
  const requested = z.uuid().safeParse((await searchParams).customerId);
  const [customerRows, settings, catalog] = await Promise.all([
    getCustomerOptions(user),
    getBusinessSettings(),
    getActiveServices(),
  ]);

  return (
    <div className="space-y-10">
      <PageHeader
        back={{ href: "/quotes", label: "Back to quotes" }}
        eyebrow="Draft"
        title="New quote"
      />
      <QuoteForm
        customers={customerRows}
        catalog={catalog.map(({ id, name, priceFrom }) => ({
          id,
          name,
          priceFrom,
        }))}
        initialCustomerId={
          requested.success &&
          customerRows.some((row) => row.id === requested.data)
            ? requested.data
            : undefined
        }
        currency={settings.currency}
        taxLabel={settings.taxLabel}
        defaultTaxRate={Number(settings.defaultTaxRate)}
        defaultValidUntil={addDaysToKey(todayKey(), settings.quoteValidityDays)}
      />
    </div>
  );
}
