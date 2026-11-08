import "server-only";
import { db } from "@/db";
import { notifications } from "@/db/schema";

/** Bell notifications for the given people (deduplicated); failures never break the caller. */
export async function notifyUsers(
  userIds: (string | null | undefined)[],
  notification: { title: string; body?: string | null; href?: string | null },
) {
  const recipients = [
    ...new Set(userIds.filter((id): id is string => Boolean(id))),
  ];
  if (recipients.length === 0) return;
  try {
    await db.insert(notifications).values(
      recipients.map((userId) => ({
        userId,
        title: notification.title.slice(0, 200),
        body: notification.body?.slice(0, 500) ?? null,
        href: notification.href ?? null,
      })),
    );
  } catch (error) {
    console.error("Notification insert failed", error);
  }
}
