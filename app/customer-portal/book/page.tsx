import { PageHeader } from "@/components/page-header";
import { BookingStepper } from "@/components/site/booking-stepper";
import { getBusinessSettings, getPublicServices } from "@/lib/business";
import { getPortalCustomer } from "@/lib/customer-profile";

/** The public booking flow with the customer's details filled in. */
export default async function PortalBookPage() {
  const [{ user, customer }, business, services] = await Promise.all([
    getPortalCustomer(),
    getBusinessSettings(),
    getPublicServices(),
  ]);

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Client portal" title="Book a time" />
      <BookingStepper
        services={services.filter((service) => service.isBookable)}
        currency={business.currency}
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
