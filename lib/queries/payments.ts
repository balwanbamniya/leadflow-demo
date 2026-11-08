import {
  and,
  eq,
  ilike,
  inArray,
  notInArray,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { db } from "@/db";
import { customers, invoices, payments, user } from "@/db/schema";
import { PAYABLE_INVOICE_STATUSES } from "@/lib/invoice-state";
import { dayParam, enumParam, likePattern } from "@/lib/queries/pagination";
import {
  addDaysToKey,
  businessMonthKey,
  startOfBusinessDay,
  todayKey,
} from "@/lib/time";

/** When the money arrived; rows from before paid_at existed fall back to creation. */
export const paymentDate =
  sql<Date>`coalesce(${payments.paidAt}, ${payments.createdAt})`.mapWith(
    payments.paidAt,
  );

/** `paymentDate >= at`, bound as an ISO timestamp (a raw SQL left side has no column encoder for Dates). */
function paidOnOrAfter(at: Date | null) {
  return at
    ? sql`${paymentDate} >= ${at.toISOString()}::timestamptz`
    : undefined;
}

function paidBefore(at: Date | null) {
  return at
    ? sql`${paymentDate} < ${at.toISOString()}::timestamptz`
    : undefined;
}

/** Captured payments on the outer `invoices` row — literal names, since Drizzle leaves select-list columns unqualified. */
export const invoicePaid = sql<string>`coalesce((select sum(p.amount) from payments p where p.invoice_id = "invoices"."id" and p.status = 'captured'), 0)`;

export type PaymentFilterParams = {
  q?: string;
  status?: string;
  method?: string;
  from?: string;
  to?: string;
};

/** The /payments filters, shared by the page and its CSV export so both list the same rows. */
export function paymentFilters(params: PaymentFilterParams) {
  const status = enumParam(params.status, payments.status.enumValues);
  const method = enumParam(params.method, payments.method.enumValues);
  const from = dayParam(params.from);
  const to = dayParam(params.to);
  const q = params.q?.trim() ?? "";
  const like = q ? likePattern(q) : "";

  const conditions: (SQL | undefined)[] = [
    // `created` and `cancelled` rows are open or superseded checkout orders, not money.
    status
      ? eq(payments.status, status)
      : notInArray(payments.status, ["created", "cancelled"]),
    method ? eq(payments.method, method) : undefined,
    from ? paidOnOrAfter(startOfBusinessDay(from)) : undefined,
    to ? paidBefore(startOfBusinessDay(addDaysToKey(to, 1))) : undefined,
    like
      ? or(
          ilike(invoices.invoiceNumber, like),
          ilike(customers.name, like),
          ilike(payments.reference, like),
          ilike(payments.razorpayPaymentId, like),
        )
      : undefined,
  ];
  return {
    where: and(...conditions.filter(Boolean)),
    active: { status, method, from, to, q },
  };
}

export const paymentRowSelect = {
  id: payments.id,
  amount: payments.amount,
  currency: payments.currency,
  status: payments.status,
  method: payments.method,
  reference: payments.reference,
  razorpayPaymentId: payments.razorpayPaymentId,
  notes: payments.notes,
  paidAt: paymentDate,
  invoiceId: invoices.id,
  invoiceNumber: invoices.invoiceNumber,
  customerName: customers.name,
  recordedByName: user.name,
};

/** The joined payments query; callers add where/order/limit. */
export function paymentRowsQuery() {
  return db
    .select(paymentRowSelect)
    .from(payments)
    .innerJoin(invoices, eq(payments.invoiceId, invoices.id))
    .leftJoin(customers, eq(invoices.customerId, customers.id))
    .leftJoin(user, eq(payments.recordedBy, user.id));
}

export function paymentCountQuery(where: SQL | undefined) {
  return db
    .select({ count: sql<number>`count(*)::int` })
    .from(payments)
    .innerJoin(invoices, eq(payments.invoiceId, invoices.id))
    .leftJoin(customers, eq(invoices.customerId, customers.id))
    .where(where);
}

/**
 * Owner receivables: what's still owed, how much of it is late, what came
 * in this month (net of refunds — refunded rows leave `captured`), and how
 * long customers take to pay.
 */
export async function getReceivables() {
  const today = todayKey();
  const startOfMonth = startOfBusinessDay(`${businessMonthKey(new Date())}-01`);
  const late = sql`(${invoices.status} = 'overdue' or ${invoices.dueDate} < ${today})`;

  const [[open], [collected], [speed]] = await Promise.all([
    db
      .select({
        outstanding: sql<string>`coalesce(sum(${invoices.total} - ${invoicePaid}), 0)`,
        overdue: sql<string>`coalesce(sum(${invoices.total} - ${invoicePaid}) filter (where ${late}), 0)`,
        overdueCount: sql<number>`(count(*) filter (where ${late}))::int`,
        openCount: sql<number>`count(*)::int`,
      })
      .from(invoices)
      .where(inArray(invoices.status, [...PAYABLE_INVOICE_STATUSES])),
    db
      .select({
        thisMonth: sql<string>`coalesce(sum(${payments.amount}), 0)`,
      })
      .from(payments)
      .where(and(eq(payments.status, "captured"), paidOnOrAfter(startOfMonth))),
    db
      .select({
        avgDays: sql<
          string | null
        >`avg(extract(epoch from (${invoices.paidAt} - ${invoices.sentAt})) / 86400)`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.status, "paid"),
          sql`${invoices.paidAt} is not null and ${invoices.sentAt} is not null`,
        ),
      ),
  ]);

  return {
    outstanding: Number(open.outstanding),
    overdue: Number(open.overdue),
    overdueCount: open.overdueCount,
    openCount: open.openCount,
    collectedThisMonth: Number(collected.thisMonth),
    avgDaysToPay:
      speed.avgDays === null ? null : Math.max(0, Number(speed.avgDays)),
  };
}
