"use client";

import { PanelLeftCloseIcon, PanelLeftIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Monogram } from "@/components/brand/monogram";
import { VineRule } from "@/components/ornament/vine-rule";
import { Whiplash } from "@/components/ornament/whiplash";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { isActivePath, type NavItem, navItemsFor } from "./nav-items";
import { useUnreadCount } from "./use-unread-count";

const itemBase = [
  "group/nav relative flex items-center gap-3",
  "h-10 px-3",
  "text-sm font-medium",
  "rounded-sm transition-colors",
  "focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none",
].join(" ");

const itemState = {
  idle: "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground",
  active: "bg-sidebar-accent text-sidebar-accent-foreground",
  disabled: "cursor-not-allowed text-sidebar-foreground/35",
};

/** Cerulean rule with a leaf, marking the current page. */
function ActiveMark() {
  return (
    <span
      aria-hidden="true"
      className="absolute top-1.5 bottom-1.5 left-0 w-0.5 bg-sidebar-primary"
    >
      <span className="absolute top-1/2 -left-[3px] size-2 -translate-y-1/2 rotate-45 bg-sidebar-primary" />
    </span>
  );
}

const badgeClass =
  "ml-auto min-w-5 h-5 px-1.5 inline-flex items-center justify-center rounded-full bg-sidebar-primary text-[0.6875rem] font-semibold tabular text-sidebar-primary-foreground";

function SidebarLink({
  item,
  collapsed,
  active,
  unread,
}: {
  item: NavItem;
  collapsed: boolean;
  active: boolean;
  unread: number;
}) {
  const Icon = item.icon;
  const content = (
    <>
      {active && <ActiveMark />}
      <Icon
        className={cn("size-4 shrink-0", active && "text-sidebar-primary")}
        aria-hidden="true"
      />
      <span className={cn("truncate", collapsed && "sr-only")}>
        {item.label}
      </span>
      {item.unreadBadge && unread > 0 && (
        <span
          className={cn(badgeClass, collapsed && "absolute top-1 right-1 ml-0")}
        >
          {unread > 99 ? "99+" : unread}
          <span className="sr-only"> unread</span>
        </span>
      )}
      {!item.enabled && !collapsed && (
        <span className="ml-auto font-nouveau text-[0.6875rem] italic">
          soon
        </span>
      )}
    </>
  );

  const element = item.enabled ? (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        itemBase,
        active ? itemState.active : itemState.idle,
        collapsed && "justify-center px-0",
      )}
    >
      {content}
    </Link>
  ) : (
    <span
      aria-disabled="true"
      className={cn(
        itemBase,
        itemState.disabled,
        collapsed && "justify-center px-0",
      )}
    >
      {content}
    </span>
  );

  if (!collapsed) return element;

  return (
    <Tooltip>
      <TooltipTrigger render={element} />
      <TooltipContent side="right">{item.label}</TooltipContent>
    </Tooltip>
  );
}

export function Sidebar({ role }: { role: string | null | undefined }) {
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname();
  const unread = useUnreadCount(Boolean(role));

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-screen shrink-0 flex-col bg-sidebar text-sidebar-foreground transition-[width] sm:flex print:hidden",
        collapsed ? "w-[4.5rem]" : "w-64",
      )}
    >
      <VineRule
        orientation="vertical"
        className="absolute inset-y-0 right-0 text-sidebar-primary/20 pointer-events-none"
      />

      <div
        className={cn(
          "flex h-20 items-center gap-2 px-4",
          collapsed && "justify-center px-0",
        )}
      >
        {!collapsed && (
          <Link
            href="/dashboard"
            aria-label="LeadFlow dashboard"
            className="text-sidebar-foreground"
          >
            <Monogram markClassName="text-sidebar-foreground" />
          </Link>
        )}
        <button
          type="button"
          onClick={() => setCollapsed((value) => !value)}
          className="ml-auto rounded-sm p-2 text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
        >
          {collapsed ? (
            <PanelLeftIcon className="size-4" aria-hidden="true" />
          ) : (
            <PanelLeftCloseIcon className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>

      <nav
        aria-label="Main"
        className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 pr-5"
      >
        {!collapsed && (
          <p className="mb-2 px-3 eyebrow text-sidebar-muted">Workspace</p>
        )}
        {navItemsFor(role).map((item) => (
          <SidebarLink
            key={item.label}
            item={item}
            collapsed={collapsed}
            active={item.enabled && isActivePath(pathname, item.href)}
            unread={unread}
          />
        ))}
      </nav>

      {!collapsed && (
        <div className="px-6 pt-4 pb-6 pr-8">
          <Whiplash className="h-4 w-full text-sidebar-primary/50" />
          <p className="mt-2 font-nouveau text-xs italic text-sidebar-muted">
            Modernist Secession
          </p>
        </div>
      )}
    </aside>
  );
}
