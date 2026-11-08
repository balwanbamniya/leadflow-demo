import "server-only";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { createElement } from "react";
import { db } from "@/db";
import { user } from "@/db/schema";
import { TeamAlertEmail } from "@/emails/team-alert";
import { appUrl, getBusinessSettings, toEmailBrand } from "@/lib/business";
import { sendEmail } from "@/lib/email";
import { notifyUsers } from "@/lib/notifications";

/**
 * Emails the people who should act: the assigned team member if there is
 * one, otherwise every active owner, plus the business inbox from settings.
 */
export async function notifyTeam({
  heading,
  lines,
  path,
  actionLabel,
  assigneeId,
}: {
  heading: string;
  lines: string[];
  /** Dashboard path the button opens, e.g. "/leads/…". */
  path: string;
  actionLabel: string;
  assigneeId?: string | null;
}) {
  const settings = await getBusinessSettings();
  const recipients = await db
    .select({ id: user.id, email: user.email })
    .from(user)
    .where(
      and(
        assigneeId ? eq(user.id, assigneeId) : inArray(user.role, ["owner"]),
        isNull(user.deactivatedAt),
      ),
    );
  // Every email alert also lands on the recipients' bell.
  await notifyUsers(
    recipients.map((row) => row.id),
    { title: heading, body: lines[0] ?? null, href: path },
  );

  const to = [
    ...new Set(
      [...recipients.map((row) => row.email), settings.email].filter(
        (email): email is string => Boolean(email),
      ),
    ),
  ];
  if (to.length === 0) return;

  await sendEmail({
    to,
    subject: heading,
    react: createElement(TeamAlertEmail, {
      brand: toEmailBrand(settings),
      heading,
      lines,
      actionLabel,
      actionUrl: appUrl(path),
    }),
  });
}
