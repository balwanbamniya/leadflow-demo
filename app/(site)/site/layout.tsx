import { MessageCircleIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { BusinessLockup } from "@/components/brand/business-lockup";
import { VineRule } from "@/components/ornament/vine-rule";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { getBusinessHours, getBusinessSettings } from "@/lib/business";
import { getSession } from "@/lib/dal";
import { whatsappLink } from "@/lib/phone";
import { WEEKDAYS } from "@/lib/settings-options";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const business = await getBusinessSettings();
  return {
    title: { default: business.name, template: `%s — ${business.name}` },
    description: `Book online or request a quote from ${business.name}.`,
  };
}

const shell = "mx-auto w-full max-w-6xl px-4 sm:px-8";
const navLinkClass =
  "hidden text-sm font-medium text-muted-foreground transition-colors hover:text-foreground sm:block";

/** Monday-first opening hours, e.g. "Mon 9:30–13:00, 14:00–18:30". */
function hoursSummary(
  hours: { weekday: number; opensAt: string; closesAt: string }[],
) {
  return [1, 2, 3, 4, 5, 6, 0].map((weekday) => {
    const ranges = hours
      .filter((range) => range.weekday === weekday)
      .map(
        (range) => `${range.opensAt.slice(0, 5)}–${range.closesAt.slice(0, 5)}`,
      );
    return {
      day: WEEKDAYS[weekday].slice(0, 3),
      text: ranges.length ? ranges.join(", ") : "Closed",
    };
  });
}

/** The business's public storefront — branded from settings. */
export default async function SiteLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [business, hours, session] = await Promise.all([
    getBusinessSettings(),
    getBusinessHours(),
    getSession(),
  ]);
  const activeUser =
    session && !session.user.deactivatedAt ? session.user : null;
  const accountHref = activeUser
    ? activeUser.role === "customer"
      ? "/customer-portal"
      : "/dashboard"
    : "/login";
  const accountLabel = activeUser
    ? activeUser.role === "customer"
      ? "Client portal"
      : "Dashboard"
    : "Client login";

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-30 border-b border-hairline bg-background/85 backdrop-blur-md print:hidden">
        <div
          className={cn(shell, "flex h-16 items-center justify-between gap-4")}
        >
          <Link href="/" className="min-w-0 text-foreground">
            <BusinessLockup name={business.name} logoUrl={business.logoUrl} />
          </Link>
          <nav aria-label="Site" className="flex items-center gap-5">
            <Link href="/#services" className={navLinkClass}>
              Services
            </Link>
            <Link href="/site/quote" className={navLinkClass}>
              Get a quote
            </Link>
            <Link
              href={accountHref}
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {accountLabel}
            </Link>
            <ThemeToggle />
            <Button nativeButton={false} render={<Link href="/site/book" />}>
              Book now
            </Button>
          </nav>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="mt-16 bg-sidebar text-sidebar-foreground print:hidden">
        <VineRule className="text-sidebar-primary/40" />
        <div className={cn(shell, "grid gap-8 py-10 sm:grid-cols-3")}>
          <div className="space-y-2 text-sm">
            <p className="font-display text-lg font-bold">{business.name}</p>
            {business.address && (
              <p className="whitespace-pre-line text-sidebar-foreground/70">
                {business.address}
              </p>
            )}
          </div>
          <div className="space-y-1 text-sm">
            <p className="eyebrow text-sidebar-foreground/60">Contact</p>
            {business.phone && (
              <a
                href={`tel:${business.phone}`}
                className="block hover:underline"
              >
                {business.phone}
              </a>
            )}
            {business.email && (
              <a
                href={`mailto:${business.email}`}
                className="block hover:underline"
              >
                {business.email}
              </a>
            )}
            {business.whatsappNumber && (
              <a
                href={whatsappLink(
                  business.whatsappNumber,
                  `Hi ${business.name}!`,
                )}
                className="inline-flex items-center gap-1.5 hover:underline"
              >
                <MessageCircleIcon className="size-4" aria-hidden="true" />
                WhatsApp us
              </a>
            )}
          </div>
          <div className="space-y-1 text-sm">
            <p className="eyebrow text-sidebar-foreground/60">Opening hours</p>
            <dl className="grid grid-cols-[3rem_1fr] gap-x-2 gap-y-0.5 tabular">
              {hoursSummary(hours).map((row) => (
                <div key={row.day} className="contents">
                  <dt className="text-sidebar-foreground/60">{row.day}</dt>
                  <dd>{row.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <p
          className={cn(
            shell,
            "pb-6 font-nouveau text-xs italic text-sidebar-foreground/50",
          )}
        >
          © {new Date().getFullYear()} {business.name}. All rights reserved.
        </p>
      </footer>
    </div>
  );
}
