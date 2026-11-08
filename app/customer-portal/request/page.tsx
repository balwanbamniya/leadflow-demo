import { PageHeader } from "@/components/page-header";
import { QuoteRequestForm } from "@/components/site/quote-request-form";
import { getPublicServices } from "@/lib/business";
import { getPortalCustomer } from "@/lib/customer-profile";
import { todayKey } from "@/lib/time";

/** "Request a quote" with the customer's details filled in. */
export default async function PortalRequestPage() {
  const [{ user, customer }, services] = await Promise.all([
    getPortalCustomer(),
    getPublicServices(),
  ]);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Client portal"
        title="New request"
        description="Tell us about the job and we'll send a quote."
      />
      <QuoteRequestForm
        services={services.map(({ id, name }) => ({ id, name }))}
        today={todayKey()}
        defaults={{
          name: customer?.name ?? user.name,
          email: user.email,
          phone: customer?.phone,
        }}
        attribution={{ utm_source: "client-portal" }}
      />
    </div>
  );
}
