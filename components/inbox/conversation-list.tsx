import { SearchIcon } from "lucide-react";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { formatListTime } from "@/lib/format";
import type { ConversationListItem, InboxView } from "@/lib/queries/inbox";
import { cn } from "@/lib/utils";
import { ChannelIcon } from "./channel-icon";

const VIEW_LABELS: Record<InboxView, string> = {
  all: "All",
  mine: "Mine",
  unassigned: "Unassigned",
  whatsapp: "WhatsApp",
  email: "Email",
  portal: "Portal",
};

const chipClass =
  "inline-flex h-7 items-center px-2.5 text-xs font-semibold rounded-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const rowClass =
  "flex gap-3 px-4 py-3 border-b border-hairline transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:bg-accent";
const unreadPillClass =
  "min-w-5 h-5 px-1.5 inline-flex items-center justify-center rounded-full bg-primary text-[0.6875rem] font-semibold tabular text-primary-foreground";

export type InboxQuery = { view: InboxView; q: string; showClosed: boolean };

/** Keeps the list's filters on every link, so opening a thread doesn't reset them. */
export function inboxHref(
  path: string,
  query: InboxQuery,
  change: Partial<InboxQuery> = {},
) {
  const next = { ...query, ...change };
  const params = new URLSearchParams();
  if (next.view !== "all") params.set("view", next.view);
  if (next.q) params.set("q", next.q);
  if (next.showClosed) params.set("closed", "1");
  const search = params.toString();
  return search ? `${path}?${search}` : path;
}

/** Filter chips, search and the threads themselves; the active thread is highlighted. */
export function ConversationList({
  items,
  activeId,
  query,
  className,
}: {
  items: ConversationListItem[];
  activeId?: string;
  query: InboxQuery;
  className?: string;
}) {
  return (
    <section
      aria-label="Conversations"
      className={cn(
        "flex min-h-0 flex-col overflow-hidden rounded-lg bg-card ring-1 ring-border/70",
        className,
      )}
    >
      <div className="space-y-3 border-b border-hairline p-3">
        <form action="/inbox" className="relative">
          {query.view !== "all" && (
            <input type="hidden" name="view" value={query.view} />
          )}
          {query.showClosed && <input type="hidden" name="closed" value="1" />}
          <SearchIcon
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            name="q"
            defaultValue={query.q}
            placeholder="Search name, number, message"
            aria-label="Search conversations"
            className="pl-9"
          />
        </form>
        <nav aria-label="Inbox views" className="flex flex-wrap gap-1">
          {(Object.keys(VIEW_LABELS) as InboxView[]).map((view) => (
            <Link
              key={view}
              href={inboxHref("/inbox", query, { view })}
              aria-current={query.view === view ? "page" : undefined}
              className={cn(
                chipClass,
                query.view === view
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
              )}
            >
              {VIEW_LABELS[view]}
            </Link>
          ))}
        </nav>
        <Link
          href={inboxHref(activeId ? `/inbox/${activeId}` : "/inbox", query, {
            showClosed: !query.showClosed,
          })}
          className="block text-xs text-link hover:underline"
        >
          {query.showClosed ? "Hide closed" : "Show closed"}
        </Link>
      </div>

      <ol className="min-h-0 flex-1 overflow-y-auto">
        {items.map((item) => {
          const active = item.id === activeId;
          const unread = item.unreadCount > 0;
          return (
            <li key={item.id}>
              <Link
                href={inboxHref(`/inbox/${item.id}`, query)}
                aria-current={active ? "page" : undefined}
                className={cn(rowClass, active && "bg-accent")}
              >
                <ChannelIcon channel={item.channel} className="mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p
                      className={cn(
                        "truncate text-sm text-foreground",
                        unread ? "font-semibold" : "font-medium",
                      )}
                    >
                      {item.contactName || item.externalKey}
                    </p>
                    <time
                      dateTime={item.lastMessageAt.toISOString()}
                      className="shrink-0 text-xs tabular text-muted-foreground"
                    >
                      {formatListTime(item.lastMessageAt)}
                    </time>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <p
                      className={cn(
                        "truncate text-sm",
                        unread ? "text-foreground" : "text-muted-foreground",
                      )}
                    >
                      {item.lastMessagePreview ?? "No messages yet"}
                    </p>
                    {unread && (
                      <span className={unreadPillClass}>
                        {item.unreadCount}
                        <span className="sr-only"> unread</span>
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.assigneeName ?? "Unassigned"}
                    {item.status !== "open" && ` · ${item.status}`}
                  </p>
                </div>
              </Link>
            </li>
          );
        })}
        {items.length === 0 && (
          <li className="px-4 py-10 text-center font-nouveau text-sm italic text-muted-foreground">
            {query.q
              ? "Nothing matches that search."
              : "No conversations here."}
          </li>
        )}
      </ol>
    </section>
  );
}
