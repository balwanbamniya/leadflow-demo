import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { servicePrice } from "@/components/site/service-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CtaButton } from "@/components/ui/cta-button";
import { db } from "@/db";
import { services } from "@/db/schema";
import { getBusinessSettings } from "@/lib/business";

async function findService(slug: string) {
  return db.query.services.findFirst({
    where: and(
      eq(services.slug, slug),
      eq(services.isActive, true),
      eq(services.isPublic, true),
    ),
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const service = await findService((await params).slug);
  return service
    ? { title: service.name, description: service.description }
    : {};
}

export default async function ServicePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const [service, business] = await Promise.all([
    findService((await params).slug),
    getBusinessSettings(),
  ]);
  if (!service) notFound();

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8 px-4 py-12 sm:px-8">
      <PageHeader
        back={{ href: "/site#services", label: "All services" }}
        eyebrow={`${service.durationMinutes} min · ${servicePrice(service.priceFrom, business.currency)}`}
        title={service.name}
      />
      {service.description && (
        <p className="text-lg text-muted-foreground">{service.description}</p>
      )}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3">
          {service.isBookable ? (
            <CtaButton
              nativeButton={false}
              render={<Link href={`/site/book?service=${service.slug}`} />}
            >
              Book this
            </CtaButton>
          ) : null}
          <Button
            variant={service.isBookable ? "outline" : "default"}
            size="xl"
            nativeButton={false}
            render={<Link href={`/site/quote?service=${service.slug}`} />}
          >
            Request a quote
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
