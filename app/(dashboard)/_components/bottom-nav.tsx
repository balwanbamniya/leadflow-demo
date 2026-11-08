"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { isActivePath, navItemsFor } from "./nav-items";
import { useUnreadCount } from "./use-unread-count";

const linkClass =
  "relative flex flex-1 flex-col items-center gap-1 py-2 text-[0.6875rem] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring";

export function BottomNav({ role }: { role: string | null | undefined }) {
  const pathname = usePathname();
  const mobileItems = navItemsFor(role).filter((item) => item.mobile);
  const unread = useUnreadCount(Boolean(role));

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 flex items-stretch border-t border-sidebar-border bg-sidebar pb-[env(safe-area-inset-bottom)] sm:hidden print:hidden"
    >
      {mobileItems.map((item) => {
        const active = isActivePath(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              linkClass,
              active
                ? "text-sidebar-primary"
                : "text-sidebar-foreground/70 hover:text-sidebar-foreground",
            )}
          >
            {active && (
              <span
                aria-hidden="true"
                className="absolute top-0 h-0.5 w-8 bg-sidebar-primary"
              />
            )}
            <span className="relative">
              <item.icon className="size-5" aria-hidden="true" />
              {item.unreadBadge && unread > 0 && (
                <span className="absolute -top-1 -right-1.5 size-2.5 rounded-full bg-sidebar-primary ring-2 ring-sidebar">
                  <span className="sr-only">{unread} unread</span>
                </span>
              )}
            </span>
            {item.mobileLabel ?? item.label}
          </Link>
        );
      })}
    </nav>
  );
}
