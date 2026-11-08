"use client";

import { BellIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatListTime } from "@/lib/format";
import { cn } from "@/lib/utils";

type Item = {
  id: string;
  title: string;
  body: string | null;
  href: string | null;
  readAt: string | null;
  createdAt: string;
};

const POLL_MS = 30_000;
const countClass =
  "absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 inline-flex items-center justify-center rounded-full bg-primary text-[0.625rem] font-semibold tabular text-primary-foreground";

/** Topbar bell: new leads, booking requests, payments, messages and tasks — the same alerts as the team emails. */
export function NotificationsBell() {
  const router = useRouter();
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<Item[]>([]);

  const load = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    fetch("/api/notifications")
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { unread: number; items: Item[] } | null) => {
        if (!body) return;
        setUnread(body.unread);
        setItems(body.items);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, POLL_MS);
    document.addEventListener("visibilitychange", load);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [load]);

  function markRead(body: { all: true } | { ids: string[] }) {
    return fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then(load);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={
              unread > 0 ? `Notifications, ${unread} unread` : "Notifications"
            }
          >
            <BellIcon aria-hidden="true" />
            {unread > 0 && (
              <span className={countClass} aria-hidden="true">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </Button>
        }
      />
      <DropdownMenuContent
        align="end"
        className="w-80 max-w-[calc(100vw-2rem)]"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center justify-between gap-2">
            Notifications
            {unread > 0 && (
              <button
                type="button"
                onClick={() => markRead({ all: true })}
                className="text-xs font-normal text-link hover:underline"
              >
                Mark all read
              </button>
            )}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup className="max-h-96 overflow-y-auto">
          {items.length === 0 && (
            <p className="px-3 py-6 text-center font-nouveau text-sm italic text-muted-foreground">
              You&apos;re all caught up.
            </p>
          )}
          {items.map((item) => (
            <DropdownMenuItem
              key={item.id}
              onClick={() => {
                if (!item.readAt) void markRead({ ids: [item.id] });
                if (item.href) router.push(item.href);
              }}
              className="flex items-start gap-2.5 py-2"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "mt-1.5 size-2 shrink-0 rounded-full",
                  item.readAt ? "bg-transparent" : "bg-primary",
                )}
              />
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    "block text-sm",
                    item.readAt
                      ? "text-muted-foreground"
                      : "font-medium text-foreground",
                  )}
                >
                  {item.title}
                </span>
                {item.body && (
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {item.body}
                  </span>
                )}
                <span className="mt-0.5 block text-[0.6875rem] text-muted-foreground">
                  {formatListTime(new Date(item.createdAt))}
                </span>
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
