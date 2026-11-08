import type { Metadata } from "next";
import { headers } from "next/headers";
import { PageHeader } from "@/components/page-header";
import { QuoteRequestForm } from "@/components/site/quote-request-form";
import { attributionFrom } from "@/lib/attribution";
import { getBusinessSettings, getPublicServices } from "@/lib/business";
import { todayKey } from "@/lib/time";

export const metadata: Metadata = { title: "Request a quote" };

export default async function QuotePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const [business, services] = await Promise.all([
    getBusinessSettings(),
    getPublicServices(),
  ]);
  const preselected = services.find(
    (service) => service.slug === params.service,
  );

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8 px-4 py-12 sm:px-8">
      <PageHeader
        eyebrow={business.name}
        title="Request a quote"
        description="Tell us about the job — photos help — and we'll send a clear, no-obligation quote."
      />
      <QuoteRequestForm
        services={services.map(({ id, name }) => ({ id, name }))}
        initialServiceId={preselected?.id}
        today={todayKey()}
        attribution={{
          ...attributionFrom(params),
          referrer: (await headers()).get("referer") ?? undefined,
        }}
      />
    </div>
  );
}
