import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { cache } from "react";
import { z } from "zod";
import { auth } from "@/auth";

export type Role = "owner" | "staff" | "customer";

export const getSession = cache(async () =>
  auth.api.getSession({ headers: await headers() }),
);

export const verifySession = cache(async () => {
  const session = await getSession();
  if (!session) redirect("/login");
  // Sessions are revoked on deactivation; this catches any that slip through.
  if (session.user.deactivatedAt) redirect("/login?error=deactivated");
  return session;
});

export const getCurrentUser = cache(async () => (await verifySession()).user);

export async function requireRole(...allowedRoles: Role[]) {
  const user = await getCurrentUser();
  if (!user.role) notFound();
  if (!allowedRoles.includes(user.role)) {
    redirect(user.role === "customer" ? "/customer-portal" : "/dashboard");
  }
  return user;
}

/** Every dashboard page calls this itself: layouts don't re-run on client navigation, so the shell's check alone isn't a guard. */
export const requireStaff = () => requireRole("owner", "staff");

export const requireOwner = () => requireRole("owner");

/**
 * Route-handler counterpart of `requireRole`: answers 401/403 JSON instead of
 * redirecting, since a fetch() caller can't follow a redirect to an HTML page.
 */
export async function authorizeApi(...allowedRoles: Role[]) {
  const session = await getSession();
  if (!session || session.user.deactivatedAt) {
    return {
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    } as const;
  }
  if (!session.user.role || !allowedRoles.includes(session.user.role)) {
    return {
      error: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    } as const;
  }
  return { user: session.user } as const;
}

/** Route `[id]` params reach Postgres as uuids — a malformed one would surface as a 500, so it 404s here instead. */
export function parseId(raw: string) {
  const parsed = z.uuid().safeParse(raw);
  if (!parsed.success) notFound();
  return parsed.data;
}
