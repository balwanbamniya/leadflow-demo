import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChannelIcon } from "@/components/inbox/channel-icon";
import { Composer } from "@/components/inbox/composer";
import {
  AutoRefresh,
  MarkRead,
  ThreadViewport,
} from "@/components/inbox/conversation-controls";
import {
  ConversationList,
  inboxHref,
} from "@/components/inbox/conversation-list";
import { ConversationPanel } from "@/components/inbox/conversation-panel";
import { MessageThread } from "@/components/inbox/message-thread";
import { GenericStatusBadge } from "@/components/status-badge";
import { db } from "@/db";
import { messageTemplates, user } from "@/db/schema";
import { isWithinWhatsAppWindow } from "@/lib/channels/parse";
import { parseId, requireStaff } from "@/lib/dal";
import { features } from "@/lib/env";
import { variablesFor } from "@/lib/inbox/variables";
import { findScopedConversation, isOwner } from "@/lib/permissions";
import { getConversationThread, listConversations } from "@/lib/queries/inbox";
import {
  conversationChannelLabels,
  conversationStatusLabels,
  conversationStatusVariants,
} from "@/lib/status-maps";
import { cn } from "@/lib/utils";
import {
  type InboxSearchParams,
  inboxGridClass,
  parseInboxQuery,
  threadPaneHeight,
} from "../_query";

export default async function ConversationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<InboxSearchParams>;
}) {
  const viewer = await requireStaff();
  const id = parseId((await params).id);
  const query = parseInboxQuery(await searchParams);

  // Scope first: staff only open their own or unassigned threads.
  if (!(await findScopedConversation(viewer, id))) notFound();

  const [thread, items, templates, team] = await Promise.all([
    getConversationThread(id),
    listConversations(viewer, query),
    db.query.messageTemplates.findMany({
      where: eq(messageTemplates.isActive, true),
      orderBy: asc(messageTemplates.sortOrder),
    }),
    db.query.user.findMany({
      where: and(
        inArray(user.role, ["owner", "staff"]),
        isNull(user.deactivatedAt),
      ),
      columns: { id: true, name: true },
      orderBy: asc(user.name),
    }),
  ]);
  if (!thread) notFound();
  const { conversation } = thread;
  const variables = await variablesFor(conversation);
  const name = conversation.contactName || conversation.externalKey;

  return (
    <div className="space-y-4">
      <div className={inboxGridClass}>
        <ConversationList
          items={items}
          activeId={conversation.id}
          query={query}
          className={cn("hidden lg:flex", threadPaneHeight)}
        />

        <section
          aria-label={`Conversation with ${name}`}
          className={cn(
            "flex h-[calc(100dvh-10rem)] min-h-[28rem] flex-col overflow-hidden rounded-lg bg-card ring-1 ring-border/70",
            threadPaneHeight,
          )}
        >
          <header className="flex items-center gap-3 border-b border-hairline px-4 py-3">
            <Link
              href={inboxHref("/inbox", query)}
              className="rounded-sm p-1 text-muted-foreground hover:text-foreground lg:hidden"
              aria-label="All conversations"
            >
              <ArrowLeftIcon className="size-4" aria-hidden="true" />
            </Link>
            <ChannelIcon channel={conversation.channel} />
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-display text-lg font-bold text-foreground">
                {name}
              </h1>
              <p className="truncate text-xs text-muted-foreground">
                {conversationChannelLabels[conversation.channel]}
                {conversation.channel !== "portal" &&
                  ` · ${conversation.externalKey}`}
              </p>
            </div>
            <GenericStatusBadge
              status={conversation.status}
              labels={conversationStatusLabels}
              variants={conversationStatusVariants}
            />
          </header>

          <ThreadViewport count={thread.messages.length}>
            <MessageThread messages={thread.messages} contactName={name} />
          </ThreadViewport>

          <div className="border-t border-hairline p-4">
            <Composer
              conversationId={conversation.id}
              channel={conversation.channel}
              windowOpen={isWithinWhatsAppWindow(conversation.lastInboundAt)}
              optedOut={Boolean(conversation.optedOutAt)}
              templates={templates.map((template) => ({
                id: template.id,
                name: template.name,
                body: template.body,
                approved: Boolean(template.whatsappTemplateName),
              }))}
              variables={variables}
              aiEnabled={features.ai}
            />
          </div>
        </section>

        <aside
          aria-label="Contact details"
          className={cn(
            "lg:col-span-2 xl:col-span-1 xl:overflow-y-auto",
            "xl:h-[calc(100dvh-9.5rem)]",
          )}
        >
          <ConversationPanel
            conversation={conversation}
            team={team}
            canReassign={isOwner(viewer)}
            viewerId={viewer.id}
          />
        </aside>
      </div>
      <MarkRead
        conversationId={conversation.id}
        unread={conversation.unreadCount}
      />
      <AutoRefresh />
    </div>
  );
}
