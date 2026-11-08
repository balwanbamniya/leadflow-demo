import "server-only";
import { and, eq, isNull, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { customers, leads } from "@/db/schema";

/** The team's first touch on a lead (reply, status change, follow-up) — speed-to-lead counts to here. */
export async function markLeadResponded(leadId: string | null | undefined) {
  if (!leadId) return;
  await db
    .update(leads)
    .set({ firstResponseAt: new Date() })
    .where(and(eq(leads.id, leadId), isNull(leads.firstResponseAt)));
}

/** Other leads and customers sharing this email or phone — likely the same person. */
export async function findDuplicates(contact: {
  id?: string;
  email?: string | null;
  phoneE164?: string | null;
}) {
  const leadMatch = [
    contact.email
      ? sql`lower(${leads.email}) = lower(${contact.email})`
      : undefined,
    contact.phoneE164 ? eq(leads.phoneE164, contact.phoneE164) : undefined,
  ].filter((condition) => condition !== undefined);
  const customerMatch = [
    contact.email
      ? sql`lower(${customers.email}) = lower(${contact.email})`
      : undefined,
    contact.phoneE164 ? eq(customers.phoneE164, contact.phoneE164) : undefined,
  ].filter((condition) => condition !== undefined);
  if (leadMatch.length === 0) return { leads: [], customers: [] };

  const [matchingLeads, matchingCustomers] = await Promise.all([
    db
      .select({
        id: leads.id,
        name: leads.name,
        status: leads.status,
        createdAt: leads.createdAt,
      })
      .from(leads)
      .where(
        and(
          or(...leadMatch),
          contact.id ? ne(leads.id, contact.id) : undefined,
        ),
      )
      .limit(5),
    db
      .select({ id: customers.id, name: customers.name })
      .from(customers)
      .where(or(...customerMatch))
      .limit(3),
  ]);
  return { leads: matchingLeads, customers: matchingCustomers };
}
