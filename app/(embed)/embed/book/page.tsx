import { BookingStepper } from "@/components/site/booking-stepper";
import { attributionFrom } from "@/lib/attribution";
import { getBusinessSettings, getPublicServices } from "@/lib/business";

/** <iframe src="/embed/book"> — the booking flow for the client's own site. */
export default async function EmbedBookPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const attribution = attributionFrom(params);
  const [business, services] = await Promise.all([
    getBusinessSettings(),
    getPublicServices(),
  ]);
  const bookable = services.filter((service) => service.isBookable);

  return (
    <BookingStepper
      embedded
      services={bookable}
      currency={business.currency}
      initialServiceId={bookable.find((s) => s.slug === params.service)?.id}
      attribution={{
        ...attribution,
        utm_source: attribution.utm_source ?? "website-widget",
      }}
    />
  );
}
