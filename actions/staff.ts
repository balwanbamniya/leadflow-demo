"use server";

import { randomBytes } from "node:crypto";
import { and, eq, gte, inArray, isNull, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/db";
import { appointments, customers, leads, timeOff, user } from "@/db/schema";
import type { ActionState, FormState } from "@/lib/action-state";
import { requireOwner } from "@/lib/dal";

const TEAM_ROLES = ["owner", "staff"] as const;

/** Emails a set-password link (the invite path of better-auth's reset flow). */
async function sendPasswordLink(email: string) {
  await auth.api.requestPasswordReset({
    body: { email, redirectTo: "/reset-password" },
  });
}

const inviteSchema = z.object({
  name: z.string().trim().min(1, "Enter their name").max(80),
  email: z.email("Enter a valid email").trim().toLowerCase(),
  role: z.enum(TEAM_ROLES),
});

/**
 * Creates a team account with an unusable random password and emails a
 * link to choose one. Created through better-auth's internal adapter so the
 * owner's own session is never touched (signUpEmail would sign them out).
 */
export async function inviteTeamMember(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireOwner();
  const parsed = inviteSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    role: formData.get("role"),
  });
  if (!parsed.success) {
    return {
      errors: z.flattenError(parsed.error).fieldErrors as Record<
        string,
        string[]
      >,
    };
  }

  const existing = await db.query.user.findFirst({
    where: eq(sql`lower(${user.email})`, parsed.data.email),
    columns: { role: true },
  });
  if (existing) {
    return {
      errors: {
        email: [
          existing.role === "customer"
            ? "That email belongs to a client account"
            : "They're already on the team",
        ],
      },
    };
  }

  const ctx = await auth.$context;
  const created = await ctx.internalAdapter.createUser(
    {
      name: parsed.data.name,
      email: parsed.data.email,
      emailVerified: false,
      role: parsed.data.role,
    },
    { method: "admin" },
  );
  await ctx.internalAdapter.linkAccount({
    userId: created.id,
    providerId: "credential",
    accountId: created.id,
    password: await ctx.password.hash(randomBytes(32).toString("base64url")),
  });
  await sendPasswordLink(parsed.data.email);
  revalidatePath("/staff");

  return { ok: true };
}

export async function resendInvite(
  userId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  await requireOwner();
  const member = await db.query.user.findFirst({
    where: and(eq(user.id, userId), inArray(user.role, TEAM_ROLES)),
  });
  if (!member) return { error: "Team member not found." };
  await sendPasswordLink(member.email);
  return { ok: true };
}

async function ownerCount() {
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(user)
    .where(and(eq(user.role, "owner"), isNull(user.deactivatedAt)));
  return count;
}

export async function changeTeamRole(
  userId: string,
  role: (typeof TEAM_ROLES)[number],
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const me = await requireOwner();
  if (userId === me.id) return { error: "You can't change your own role." };
  if (!TEAM_ROLES.includes(role)) return { error: "Invalid role." };

  const member = await db.query.user.findFirst({
    where: and(eq(user.id, userId), inArray(user.role, TEAM_ROLES)),
  });
  if (!member) return { error: "Team member not found." };
  if (
    process.env.DEMO_SEED === "1" &&
    member.email.toLowerCase().endsWith("@demo.com")
  ) {
    return {
      error: "Demo team accounts cannot be modified in the public demo.",
    };
  }
  if (
    member.role === "owner" &&
    role === "staff" &&
    (await ownerCount()) <= 1
  ) {
    return { error: "The business needs at least one owner." };
  }

  await db.update(user).set({ role }).where(eq(user.id, userId));
  revalidatePath("/staff");
  return { ok: true };
}

/**
 * Blocks sign-in, ends their sessions, and hands open work back: their open
 * leads and customers go to the acting owner, their upcoming appointments
 * become unassigned so anyone can pick them up. History keeps their name.
 */
export async function deactivateTeamMember(
  userId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const me = await requireOwner();
  if (userId === me.id) return { error: "You can't deactivate yourself." };

  const member = await db.query.user.findFirst({
    where: and(
      eq(user.id, userId),
      inArray(user.role, TEAM_ROLES),
      isNull(user.deactivatedAt),
    ),
  });
  if (!member) return { error: "Team member not found." };
  if (
    process.env.DEMO_SEED === "1" &&
    member.email.toLowerCase().endsWith("@demo.com")
  ) {
    return {
      error: "Demo team accounts cannot be deactivated in the public demo.",
    };
  }
  if (member.role === "owner" && (await ownerCount()) <= 1) {
    return { error: "The business needs at least one owner." };
  }

  await db.batch([
    db
      .update(user)
      .set({ deactivatedAt: new Date() })
      .where(eq(user.id, userId)),
    db
      .update(leads)
      .set({ assignedTo: me.id })
      .where(
        and(
          eq(leads.assignedTo, userId),
          inArray(leads.status, ["new", "contacted", "quote_sent"]),
        ),
      ),
    db
      .update(customers)
      .set({ managedBy: me.id })
      .where(eq(customers.managedBy, userId)),
    db
      .update(appointments)
      .set({ staffId: null })
      .where(
        and(
          eq(appointments.staffId, userId),
          gte(appointments.startTime, new Date()),
          ne(appointments.status, "cancelled"),
        ),
      ),
    db
      .delete(timeOff)
      .where(and(eq(timeOff.staffId, userId), gte(timeOff.endsAt, new Date()))),
  ]);
  const ctx = await auth.$context;
  await ctx.internalAdapter.deleteUserSessions(userId);
  revalidatePath("/", "layout");

  return { ok: true };
}

export async function reactivateTeamMember(
  userId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  await requireOwner();
  const [updated] = await db
    .update(user)
    .set({ deactivatedAt: null })
    .where(and(eq(user.id, userId), inArray(user.role, TEAM_ROLES)))
    .returning({ id: user.id });
  if (updated) revalidatePath("/staff");
  return updated ? { ok: true } : { error: "Team member not found." };
}
