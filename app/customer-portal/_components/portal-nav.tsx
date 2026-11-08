"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const navItems = [
  { label: "Overview", href: "/customer-portal", exact: true },
  { label: "My Requests", href: "/customer-portal/requests" },
  { label: "Quotes", href: "/customer-portal/quotes" },
  { label: "Appointments", href: "/customer-portal/appointments" },
  { label: "Invoices", href: "/customer-portal/invoices" },
  { label: "Messages", href: "/customer-portal/messages" },
];

const linkClass =
  "relative flex h-12 shrink-0 items-center eyebrow transition-colors hover:text-foreground focus-visible:outline-none focus-visible:text-foreground";

export function PortalNav({ className }: { className?: string }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Portal" className={cn("items-center gap-6", className)}>
      {navItems.map((item) => {
        const isActive = item.exact
          ? pathname === item.href
          : pathname.startsWith(item.href);
        return (
          <Link
            key={item.label}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              linkClass,
              isActive ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {item.label}
            {isActive && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-0.5 bg-primary"
              />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
