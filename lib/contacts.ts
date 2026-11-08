import "server-only";
import { asc, eq, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { customers } from "@/db/schema";

export type Contact = {
  name: string;
  email: string;
  phone?: string | null;
  phoneE164?: string | null;
};

/**
 * The existing customer for a visitor, matched on email (case-insensitive)
 * or normalised phone. Active records win over archived ones, oldest first,
 * so repeat enquiries land on one record. WhatsApp inbound reuses this.
 */
export async function findCustomerByContact(contact: {
  email?: string | null;
  phoneE164?: string | null;
}) {
  const matches = [
    contact.email
      ? sql`lower(${customers.email}) = lower(${contact.email})`
      : undefined,
    contact.phoneE164 ? eq(customers.phoneE164, contact.phoneE164) : undefined,
  ].filter((condition) => condition !== undefined);
  if (matches.length === 0) return null;

  const found = await db.query.customers.findFirst({
    where: or(...matches),
    orderBy: [
      sql`${customers.archivedAt} is not null`,
      asc(customers.createdAt),
    ],
  });
  return found ?? null;
}

/** Bookings need a customer record; repeat visitors reuse theirs (and an archived one comes back). */
export async function findOrCreateCustomer(contact: Contact) {
  const existing = await findCustomerByContact(contact);
  if (existing) {
    const [updated] = await db
      .update(customers)
      .set({
        archivedAt: null,
        phone: existing.phone ?? contact.phone ?? null,
        phoneE164: existing.phoneE164 ?? contact.phoneE164 ?? null,
      })
      .where(eq(customers.id, existing.id))
      .returning();
    return updated;
  }
  const [created] = await db
    .insert(customers)
    .values({
      name: contact.name,
      email: contact.email,
      phone: contact.phone ?? null,
      phoneE164: contact.phoneE164 ?? null,
      notes: "Created from an online booking",
    })
    .returning();
  return created;
}
