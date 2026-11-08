import {
  CalendarCheckIcon,
  FileTextIcon,
  MessageCircleIcon,
} from "lucide-react";
import Link from "next/link";
import { IrisBloom } from "@/components/ornament/botanical";
import { SectionHeading } from "@/components/section-heading";
import { ServiceCard } from "@/components/site/service-card";
import { Button } from "@/components/ui/button";
import { CtaButton } from "@/components/ui/cta-button";
import { getBusinessSettings, getPublicServices } from "@/lib/business";
import { whatsappLink } from "@/lib/phone";
import { cn } from "@/lib/utils";

const shell = "mx-auto w-full max-w-6xl px-4 sm:px-8";

const heroArchClass =
  "relative hidden h-80 overflow-hidden arch rounded-b-md bg-accent ring-1 ring-border/70 lg:block";

const STEPS = [
  {
    icon: CalendarCheckIcon,
    title: "Pick a time or describe the job",
    body: "Book a free slot online, or send details and photos for a quote.",
  },
  {
    icon: FileTextIcon,
    title: "We confirm or quote",
    body: "You'll hear back by your preferred channel — usually the same day.",
  },
  {
    icon: MessageCircleIcon,
    title: "Track everything in one place",
    body: "Every request has its own page: times, quotes and invoices.",
  },
];

export default async function BusinessHomePage() {
  const [business, services] = await Promise.all([
    getBusinessSettings(),
    getPublicServices(),
  ]);

  return (
    <div>
      <section
        className={cn(
          shell,
          "grid items-center gap-10 py-14 lg:grid-cols-12 lg:py-20",
        )}
      >
        <div className="lg:col-span-7">
          <p className="eyebrow text-muted-foreground">
            Welcome to {business.name}
          </p>
          <h1 className="mt-4 font-display type-display font-extrabold text-balance">
            Book online in a minute, or get a quote by tomorrow.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted-foreground">
            Choose a time that suits you, or tell us about the job — with photos
            if you like — and we'll send a clear quote.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <CtaButton nativeButton={false} render={<Link href="/site/book" />}>
              Book a time
            </CtaButton>
            <Button
              variant="outline"
              size="xl"
              nativeButton={false}
              render={<Link href="/site/quote" />}
            >
              Request a quote
            </Button>
            {business.whatsappNumber && (
              <Button
                variant="ghost"
                size="xl"
                nativeButton={false}
                render={
                  // biome-ignore lint/a11y/useAnchorContent: Button renders its children (icon + "WhatsApp") into this anchor
                  <a
                    aria-label={`Message ${business.name} on WhatsApp`}
                    href={whatsappLink(
                      business.whatsappNumber,
                      `Hi ${business.name}, I'd like to ask about…`,
                    )}
                  />
                }
              >
                <MessageCircleIcon aria-hidden="true" />
                WhatsApp
              </Button>
            )}
          </div>
        </div>
        <div className="lg:col-span-5">
          <div className={heroArchClass}>
            <IrisBloom className="absolute bottom-0 left-1/2 h-[90%] w-auto -translate-x-1/2 text-primary" />
          </div>
        </div>
      </section>

      <section
        id="services"
        className={cn(shell, "scroll-mt-20 space-y-6 py-10")}
      >
        <SectionHeading>Services</SectionHeading>
        {services.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Get in touch and tell us what you need.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((service) => (
              <ServiceCard
                key={service.id}
                service={service}
                currency={business.currency}
              />
            ))}
          </div>
        )}
      </section>

      <section className={cn(shell, "space-y-6 py-10")}>
        <SectionHeading>How it works</SectionHeading>
        <ol className="grid gap-6 sm:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, body }, index) => (
            <li key={title} className="space-y-2">
              <p className="flex items-center gap-2 font-nouveau text-sm italic text-info">
                <Icon className="size-4" aria-hidden="true" />
                Step {index + 1}
              </p>
              <p className="font-display text-lg font-bold">{title}</p>
              <p className="text-sm text-muted-foreground">{body}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
