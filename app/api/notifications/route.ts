import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { authorizeApi } from "@/lib/dal";

const noStore = { headers: { "Cache-Control": "no-store" } };

/** The bell: latest 15 notifications and the unread count. */
export async function GET() {
  const authz = await authorizeApi("owner", "staff");
  if ("error" in authz) return authz.error;
  const mine = eq(notifications.userId, authz.user.id);
  const [items, [{ unread }]] = await Promise.all([
    db
      .select({
        id: notifications.id,
        title: notifications.title,
        body: notifications.body,
        href: notifications.href,
        readAt: notifications.readAt,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(mine)
      .orderBy(desc(notifications.createdAt))
      .limit(15),
    db
      .select({ unread: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(mine, isNull(notifications.readAt))),
  ]);
  return NextResponse.json({ unread, items }, noStore);
}

const markSchema = z.union([
  z.object({ all: z.literal(true) }),
  z.object({ ids: z.array(z.uuid()).min(1).max(50) }),
]);

/** Marks some (or all) of the viewer's notifications read. */
export async function POST(request: Request) {
  const authz = await authorizeApi("owner", "staff");
  if ("error" in authz) return authz.error;
  const parsed = markSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notifications.userId, authz.user.id),
        isNull(notifications.readAt),
        "ids" in parsed.data
          ? inArray(notifications.id, parsed.data.ids)
          : undefined,
      ),
    );
  return NextResponse.json({ ok: true }, noStore);
}
