import "server-only";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { requireRole } from "@/lib/dal";
import { isUniqueViolation } from "@/lib/db-errors";

/** Case-insensitive match on a customer's email — staff type addresses however they like. */
export const customerEmailIs = (email: string) =>
  sql`lower(${customers.email}) = lower(${email})`;

type PortalUser = Awaited<ReturnType<typeof requireRole>>;

export type PortalCustomer =
  | {
      user: PortalUser;
      customer: typeof customers.$inferSelect;
      pendingVerification: false;
    }
  | { user: PortalUser; customer: null; pendingVerification: true };

/**
 * The signed-in customer's CRM record, set up on first use so it covers every
 * way an account gets created (the signup form and better-auth's raw
 * /api/auth/sign-up endpoint alike).
 *
 * A record staff already made for this email (manual add or lead conversion)
 * is claimed rather than duplicated, so its history appears in the portal —
 * but only once the email is verified, otherwise anyone could sign up with
 * someone else's address and read their invoices.
 */
export const getPortalCustomer = cache(async (): Promise<PortalCustomer> => {
  const user = await requireRole("customer");

  const own = await db.query.customers.findFirst({
    where: eq(customers.userId, user.id),
  });
  if (own) return { user, customer: own, pendingVerification: false };

  const unclaimed = await db.query.customers.findFirst({
    where: and(isNull(customers.userId), customerEmailIs(user.email)),
    orderBy: asc(customers.createdAt),
  });
  if (unclaimed && !user.emailVerified) {
    return { user, customer: null, pendingVerification: true };
  }

  try {
    const [linked] = unclaimed
      ? await db
          .update(customers)
          .set({ userId: user.id })
          .where(and(eq(customers.id, unclaimed.id), isNull(customers.userId)))
          .returning()
      : await db
          .insert(customers)
          .values({ userId: user.id, name: user.name, email: user.email })
          .onConflictDoNothing({ target: customers.userId })
          .returning();
    if (linked) return { user, customer: linked, pendingVerification: false };
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
  }

  // A concurrent request for the same user linked a record first.
  const raced = await db.query.customers.findFirst({
    where: eq(customers.userId, user.id),
  });
  if (!raced) throw new Error("Could not set up the customer profile");
  return { user, customer: raced, pendingVerification: false };
});
