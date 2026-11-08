import "server-only";
import {
  and,
  desc,
  eq,
  ilike,
  isNull,
  ne,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { db } from "@/db";
import { conversations, messages, user } from "@/db/schema";
import { type Actor, conversationScope, scoped } from "@/lib/permissions";
import { likePattern } from "@/lib/queries/pagination";

export const INBOX_VIEWS = [
  "all",
  "mine",
  "unassigned",
  "whatsapp",
  "email",
  "portal",
] as const;
export type InboxView = (typeof INBOX_VIEWS)[number];

function viewFilter(view: InboxView, viewerId: string): SQL | undefined {
  switch (view) {
    case "mine":
      return eq(conversations.assignedTo, viewerId);
    case "unassigned":
      return isNull(conversations.assignedTo);
    case "whatsapp":
    case "email":
    case "portal":
      return eq(conversations.channel, view);
    default:
      return undefined;
  }
}

/** The conversation list: open threads by default, newest activity first. */
export async function listConversations(
  viewer: Actor,
  { view, q, showClosed }: { view: InboxView; q: string; showClosed: boolean },
) {
  const search = q.trim();
  const like = search ? likePattern(search) : "";
  return db
    .select({
      id: conversations.id,
      channel: conversations.channel,
      contactName: conversations.contactName,
      externalKey: conversations.externalKey,
      status: conversations.status,
      unreadCount: conversations.unreadCount,
      lastMessageAt: conversations.lastMessageAt,
      lastMessagePreview: conversations.lastMessagePreview,
      assigneeName: user.name,
    })
    .from(conversations)
    .leftJoin(user, eq(conversations.assignedTo, user.id))
    .where(
      scoped(
        conversationScope(viewer),
        viewFilter(view, viewer.id),
        showClosed ? undefined : ne(conversations.status, "closed"),
        like
          ? or(
              ilike(conversations.contactName, like),
              ilike(conversations.externalKey, like),
              ilike(conversations.lastMessagePreview, like),
            )
          : undefined,
      ),
    )
    .orderBy(desc(conversations.lastMessageAt))
    .limit(100);
}

export type ConversationListItem = Awaited<
  ReturnType<typeof listConversations>
>[number];

/** One thread with its contact records and messages (oldest first, last 200). */
export async function getConversationThread(conversationId: string) {
  const conversation = await db.query.conversations.findFirst({
    where: eq(conversations.id, conversationId),
    with: {
      customer: true,
      lead: true,
      assignee: { columns: { id: true, name: true } },
    },
  });
  if (!conversation) return null;
  const recent = await db.query.messages.findMany({
    where: eq(messages.conversationId, conversationId),
    orderBy: desc(messages.createdAt),
    limit: 200,
    with: { sender: { columns: { name: true } } },
  });
  return { conversation, messages: recent.reverse() };
}

/** Unread threads this viewer can see, for the sidebar badge. */
export async function countUnreadConversations(viewer: Actor) {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(conversations)
    .where(
      and(
        sql`${conversations.unreadCount} > 0`,
        ne(conversations.status, "closed"),
        conversationScope(viewer),
      ),
    );
  return row?.count ?? 0;
}
