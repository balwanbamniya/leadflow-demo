import { MessagesSquareIcon } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { AutoRefresh } from "@/components/inbox/conversation-controls";
import { ConversationList } from "@/components/inbox/conversation-list";
import { PageHeader } from "@/components/page-header";
import { requireStaff } from "@/lib/dal";
import { listConversations } from "@/lib/queries/inbox";
import { cn } from "@/lib/utils";
import {
  type InboxSearchParams,
  inboxGridClass,
  listPaneHeight,
  parseInboxQuery,
} from "./_query";

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<InboxSearchParams>;
}) {
  const viewer = await requireStaff();
  const query = parseInboxQuery(await searchParams);
  const items = await listConversations(viewer, query);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="§ II — Conversations"
        title="Inbox"
        description="WhatsApp, email and portal messages in one place. New contacts become leads automatically."
      />
      <div className={inboxGridClass}>
        <ConversationList
          items={items}
          query={query}
          className={cn("max-h-[75dvh] lg:max-h-none", listPaneHeight)}
        />
        <div
          className={cn(
            "hidden items-center justify-center rounded-lg bg-card ring-1 ring-border/70 lg:flex xl:col-span-2",
            listPaneHeight,
          )}
        >
          <EmptyState
            icon={MessagesSquareIcon}
            title="Pick a conversation"
            description="Replies go out on the channel the customer wrote on."
          />
        </div>
      </div>
      <AutoRefresh />
    </div>
  );
}
