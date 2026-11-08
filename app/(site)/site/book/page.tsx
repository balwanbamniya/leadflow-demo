import type { Metadata } from "next";
import { headers } from "next/headers";
import { PageHeader } from "@/components/page-header";
import { BookingStepper } from "@/components/site/booking-stepper";
import { attributionFrom } from "@/lib/attribution";
import { getBusinessSettings, getPublicServices } from "@/lib/business";

export const metadata: Metadata = { title: "Book online" };

export default async function BookPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const [business, services] = await Promise.all([
    getBusinessSettings(),
    getPublicServices(),
  ]);
  const bookable = services.filter((service) => service.isBookable);
  const preselected = bookable.find(
    (service) => service.slug === params.service,
  );

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8 px-4 py-12 sm:px-8">
      <PageHeader
        eyebrow={business.name}
        title="Book a time"
        description={
          business.autoConfirmBookings
            ? "Pick a service and a free slot — it's confirmed straight away."
            : "Pick a service and a free slot. We'll confirm it with you shortly."
        }
      />
      <BookingStepper
        services={bookable}
        currency={business.currency}
        initialServiceId={preselected?.id}
        attribution={{
          ...attributionFrom(params),
          referrer: (await headers()).get("referer") ?? undefined,
        }}
      />
    </div>
  );
}
