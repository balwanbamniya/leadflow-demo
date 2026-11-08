import "server-only";
import { and, eq, exists, inArray, isNull, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  appointments,
  conversations,
  customers,
  invoices,
  leads,
  quotes,
  tasks,
} from "@/db/schema";

/**
 * Who sees and does what. Owners see everything. Staff work the records that
 * are theirs — plus unassigned leads and appointments, so inbound enquiries
 * always have someone who can pick them up. Change a rule here and every
 * list, detail page and action follows.
 */
export type Actor = {
  id: string;
  role?: "owner" | "staff" | "customer" | null;
};

export const isOwner = (actor: Actor) => actor.role === "owner";

/** Owner-only capabilities; everything else is open to staff within their scope. */
export const can = {
  assignLeads: isOwner,
  deleteLeads: isOwner,
  archiveCustomers: isOwner,
  manageInvoices: isOwner,
  recordPayments: isOwner,
  viewRevenue: isOwner,
  viewActivityLog: isOwner,
  manageStaff: isOwner,
  manageSettings: isOwner,
} satisfies Record<string, (actor: Actor) => boolean>;

/** Leads assigned to the staff member, or to nobody yet. */
export function leadScope(actor: Actor): SQL | undefined {
  if (isOwner(actor)) return undefined;
  return or(eq(leads.assignedTo, actor.id), isNull(leads.assignedTo));
}

/** Customers the staff member manages, or has a booking or lead with. */
export function customerScope(actor: Actor): SQL | undefined {
  if (isOwner(actor)) return undefined;
  return or(
    eq(customers.managedBy, actor.id),
    exists(
      db
        .select({ id: appointments.id })
        .from(appointments)
        .where(
          and(
            eq(appointments.customerId, customers.id),
            eq(appointments.staffId, actor.id),
          ),
        ),
    ),
    exists(
      db
        .select({ id: leads.id })
        .from(leads)
        .where(
          and(
            eq(leads.customerId, customers.id),
            eq(leads.assignedTo, actor.id),
          ),
        ),
    ),
  );
}

/** Appointments the staff member runs, or that nobody has been given yet. */
export function appointmentScope(actor: Actor): SQL | undefined {
  if (isOwner(actor)) return undefined;
  return or(eq(appointments.staffId, actor.id), isNull(appointments.staffId));
}

function scopedCustomerIds(actor: Actor) {
  return db
    .select({ id: customers.id })
    .from(customers)
    .where(customerScope(actor));
}

/** Quotes for customers in the staff member's scope. */
export function quoteScope(actor: Actor): SQL | undefined {
  if (isOwner(actor)) return undefined;
  return inArray(quotes.customerId, scopedCustomerIds(actor));
}

/** Invoices for customers in the staff member's scope (read-only for staff). */
export function invoiceScope(actor: Actor): SQL | undefined {
  if (isOwner(actor)) return undefined;
  return inArray(invoices.customerId, scopedCustomerIds(actor));
}

/** Conversations assigned to the staff member, or to nobody yet (anyone may pick those up). */
export function conversationScope(actor: Actor): SQL | undefined {
  if (isOwner(actor)) return undefined;
  return or(
    eq(conversations.assignedTo, actor.id),
    isNull(conversations.assignedTo),
  );
}

/** Tasks the staff member is doing or set for someone else; owners see all. */
export function taskScope(actor: Actor): SQL | undefined {
  if (isOwner(actor)) return undefined;
  return or(eq(tasks.assignedTo, actor.id), eq(tasks.createdBy, actor.id));
}

/** `and()` that tolerates an owner's undefined scope. */
export function scoped(...conditions: (SQL | undefined)[]) {
  const present = conditions.filter((c): c is SQL => Boolean(c));
  return present.length ? and(...present) : undefined;
}

/** The lead if this actor may work on it, else null. */
export async function findScopedLead(actor: Actor, leadId: string) {
  return (
    (await db.query.leads.findFirst({
      where: scoped(eq(leads.id, leadId), leadScope(actor)),
    })) ?? null
  );
}

export async function findScopedCustomer(actor: Actor, customerId: string) {
  return (
    (await db.query.customers.findFirst({
      where: scoped(eq(customers.id, customerId), customerScope(actor)),
    })) ?? null
  );
}

export async function findScopedAppointment(
  actor: Actor,
  appointmentId: string,
) {
  return (
    (await db.query.appointments.findFirst({
      where: scoped(
        eq(appointments.id, appointmentId),
        appointmentScope(actor),
      ),
    })) ?? null
  );
}

export async function findScopedQuote(actor: Actor, quoteId: string) {
  return (
    (await db.query.quotes.findFirst({
      where: scoped(eq(quotes.id, quoteId), quoteScope(actor)),
    })) ?? null
  );
}

export async function findScopedInvoice(actor: Actor, invoiceId: string) {
  return (
    (await db.query.invoices.findFirst({
      where: scoped(eq(invoices.id, invoiceId), invoiceScope(actor)),
    })) ?? null
  );
}

export async function findScopedConversation(
  actor: Actor,
  conversationId: string,
) {
  return (
    (await db.query.conversations.findFirst({
      where: scoped(
        eq(conversations.id, conversationId),
        conversationScope(actor),
      ),
    })) ?? null
  );
}
