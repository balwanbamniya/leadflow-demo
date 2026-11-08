import Link from "next/link";
import type { ReactNode } from "react";
import { BusinessLockup } from "@/components/brand/business-lockup";
import { VineRule } from "@/components/ornament/vine-rule";
import { ThemeToggle } from "@/components/theme-toggle";
import { UserMenu } from "@/components/user-menu";
import { getBusinessSettings } from "@/lib/business";
import { getCurrentUser, requireRole } from "@/lib/dal";
import { PortalNav } from "./_components/portal-nav";

export default async function CustomerPortalLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireRole("customer");
  const [user, business] = await Promise.all([
    getCurrentUser(),
    getBusinessSettings(),
  ]);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-30 border-b border-hairline bg-background/85 backdrop-blur-md print:hidden">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-8">
          <Link
            href="/customer-portal"
            aria-label={`${business.name} client portal home`}
            className="min-w-0 max-w-64 text-foreground"
          >
            <BusinessLockup name={business.name} logoUrl={business.logoUrl} />
          </Link>
          <PortalNav className="hidden md:flex" />
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <UserMenu
              user={{
                name: user.name,
                email: user.email,
                role: "Client",
                image: user.image,
              }}
              settingsHref="/customer-portal/settings"
            />
          </div>
        </div>
        <PortalNav className="flex overflow-x-auto px-4 md:hidden print:hidden" />
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-8">
        {children}
      </main>
      <footer className="bg-sidebar text-sidebar-muted print:hidden">
        <VineRule className="text-sidebar-primary/40" />
        <p className="mx-auto max-w-6xl px-4 py-6 font-nouveau text-sm italic sm:px-8">
          {business.name} client portal
        </p>
      </footer>
    </div>
  );
}
