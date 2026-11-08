import { QuoteRequestForm } from "@/components/site/quote-request-form";
import { attributionFrom } from "@/lib/attribution";
import { getPublicServices } from "@/lib/business";
import { todayKey } from "@/lib/time";

/** <iframe src="/embed/quote"> — the quote request form for the client's own site. */
export default async function EmbedQuotePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const attribution = attributionFrom(params);
  const services = await getPublicServices();

  return (
    <QuoteRequestForm
      embedded
      services={services.map(({ id, name }) => ({ id, name }))}
      initialServiceId={services.find((s) => s.slug === params.service)?.id}
      today={todayKey()}
      attribution={{
        ...attribution,
        utm_source: attribution.utm_source ?? "website-widget",
      }}
    />
  );
}
