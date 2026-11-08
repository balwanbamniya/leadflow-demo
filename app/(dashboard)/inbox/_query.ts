import type { InboxQuery } from "@/components/inbox/conversation-list";
import { INBOX_VIEWS, type InboxView } from "@/lib/queries/inbox";

export type InboxSearchParams = { view?: string; q?: string; closed?: string };

export function parseInboxQuery(params: InboxSearchParams): InboxQuery {
  return {
    view: INBOX_VIEWS.includes(params.view as InboxView)
      ? (params.view as InboxView)
      : "all",
    q: (params.q ?? "").slice(0, 100),
    showClosed: params.closed === "1",
  };
}

/** List + thread, with the contact panel beside them on wide screens (below them on laptops). */
export const inboxGridClass =
  "grid items-start gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] xl:grid-cols-[22rem_minmax(0,1fr)_17rem]";

/** Panes fill the viewport below the page header (list page) or the top bar (thread page). */
export const listPaneHeight = "lg:h-[calc(100dvh-15rem)] lg:min-h-[30rem]";
export const threadPaneHeight = "lg:h-[calc(100dvh-9.5rem)] lg:min-h-[30rem]";
