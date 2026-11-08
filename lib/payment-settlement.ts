import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { invoices, payments } from "@/db/schema";
import { type Actor, logActivity } from "@/lib/audit";
import { formatMoney } from "@/lib/format";
import { notifyTeam } from "@/lib/notify";
import { capturedTotal } from "@/lib/payments";
import { toPaise } from "@/lib/razorpay";
import { sendPaymentReceipt } from "@/lib/receipts";
import { todayKey } from "@/lib/time";

/**
 * Acquires a row-level lock on the parent invoice inside `db.batch([...])`.
 * `drizzle-orm/neon-http` executes `db.batch` as a single-request SQL transaction
 * (`BEGIN … COMMIT` via `Neon-Batch-Transactional: true`). Under Postgres
 * `READ COMMITTED`, locking the parent `invoices` row first forces concurrent
 * payment batches to wait and take a fresh snapshot before running the
 * conditional `INSERT INTO payments … SELECT` statement.
 */
export function lockInvoice(invoiceId: string) {
  return db.execute(
    sql`select ${invoices.id} from ${invoices} where ${invoices.id} = ${invoiceId} for update`,
  );
}

/** Cancels any open (`created`) Razorpay orders on this invoice so stale amounts cannot be reused. */
export async function cancelOpenOrders(invoiceId: string) {
  await db
    .update(payments)
    .set({ status: "cancelled" })
    .where(
      and(eq(payments.invoiceId, invoiceId), eq(payments.status, "created")),
    );
}

/**
 * Conditional insert for an offline payment: inserts the `captured` row only if
 * the invoice is payable (`sent` or `overdue`) and existing captured payments
 * plus `amount` do not exceed `invoices.total`.
 */
export function insertOfflinePaymentIfCovered({
  invoiceId,
  amount,
  method,
  reference,
  paidAt,
  recordedBy,
  notes,
}: {
  invoiceId: string;
  amount: string;
  method: typeof payments.$inferInsert.method;
  reference: string | null;
  paidAt: Date | null;
  recordedBy: string;
  notes: string | null;
}) {
  return db
    .insert(payments)
    .select(
      sql`select
        gen_random_uuid(),
        ${invoices.id},
        null,
        null,
        null,
        ${amount}::numeric,
        ${invoices.currency},
        'captured'::payment_status,
        ${method}::payment_method,
        ${reference},
        ${(paidAt ?? new Date()).toISOString()}::timestamptz,
        ${recordedBy},
        ${notes},
        null,
        null,
        now()
      from ${invoices}
      where ${invoices.id} = ${invoiceId}
        and ${invoices.status} in ('sent', 'overdue')
        and (
          select coalesce(sum(${payments.amount}), 0) from ${payments}
          where ${payments.invoiceId} = ${invoices.id} and ${payments.status} = 'captured'
        ) + ${amount}::numeric <= ${invoices.total}`,
    )
    .returning({ id: payments.id });
}

/** Captured payments still cover the invoice total — evaluated inside the UPDATE so it can't race another settlement. */
const coveredByCapturedPayments = sql`(
  select coalesce(sum(${payments.amount}), 0) from ${payments}
  where ${payments.invoiceId} = ${invoices.id} and ${payments.status} = 'captured'
) >= ${invoices.total}`;

/** Flips a sent/overdue invoice to paid once captured payments cover its total. Returns whether it flipped. */
export async function markInvoicePaidIfSettled(invoiceId: string) {
  const [updated] = await db
    .update(invoices)
    .set({ status: "paid", paidAt: new Date() })
    .where(
      and(
        eq(invoices.id, invoiceId),
        inArray(invoices.status, ["sent", "overdue"]),
        coveredByCapturedPayments,
      ),
    )
    .returning({ id: invoices.id });
  return Boolean(updated);
}

/**
 * Puts a paid invoice back to unpaid when a refund leaves it no longer
 * covered — overdue if its due date has already passed.
 */
export async function reopenInvoiceIfUnderpaid(invoiceId: string) {
  await db
    .update(invoices)
    .set({
      status: sql`(case when ${invoices.dueDate} < ${todayKey()} then 'overdue' else 'sent' end)::invoice_status`,
      paidAt: null,
    })
    .where(
      and(
        eq(invoices.id, invoiceId),
        eq(invoices.status, "paid"),
        sql`not ${coveredByCapturedPayments}`,
      ),
    );
}

/** The subset of Razorpay's payment entity worth keeping for support and receipts. */
export type RazorpayPaymentSummary = {
  id: string;
  method?: string;
  amount?: number | string;
  currency?: string;
  email?: string;
  contact?: string | number;
};

/**
 * Marks a Razorpay order's payment row captured. Shared by the browser verify
 * call and the webhook — whichever lands first wins; the second is a no-op
 * because only `created`/`failed` rows (a failed attempt can be retried on the
 * same order) are touched, never a captured or refunded one.
 */
export async function settleRazorpayPayment({
  orderId,
  payment,
  actor,
  signatureVerified,
}: {
  orderId: string;
  payment: RazorpayPaymentSummary;
  actor: Actor;
  signatureVerified: boolean;
}) {
  const [row] = await db
    .update(payments)
    .set({
      status: "captured",
      method: "razorpay",
      paidAt: new Date(),
      razorpayPaymentId: payment.id,
      razorpayResponse: payment,
      ...(signatureVerified ? { signatureVerifiedAt: new Date() } : {}),
    })
    .where(
      and(
        eq(payments.razorpayOrderId, orderId),
        inArray(payments.status, ["created", "failed", "cancelled"]),
      ),
    )
    .returning();
  if (!row) return { settled: false as const };

  await cancelOpenOrders(row.invoiceId);
  const invoicePaid = await markInvoicePaidIfSettled(row.invoiceId);
  const invoice = await db.query.invoices.findFirst({
    where: eq(invoices.id, row.invoiceId),
    with: {
      customer: { columns: { name: true } },
      payments: { columns: { status: true, amount: true } },
    },
  });

  const overpaidPaise = invoice
    ? toPaise(capturedTotal(invoice.payments ?? [])) - toPaise(invoice.total)
    : 0;
  const overpaidBy =
    overpaidPaise > 0 ? (overpaidPaise / 100).toFixed(2) : null;

  await logActivity(actor, "invoice", row.invoiceId, "paid_online", {
    razorpayPaymentId: payment.id,
    amount: row.amount,
    invoicePaid,
  });
  if (overpaidBy) {
    await logActivity(actor, "invoice", row.invoiceId, "overpaid", {
      razorpayPaymentId: payment.id,
      amount: row.amount,
      overpaidBy,
    });
  }

  await sendPaymentReceipt(row.id);
  if (invoice) {
    if (overpaidBy) {
      await notifyTeam({
        heading: `Overpayment of ${formatMoney(overpaidBy, row.currency)} on ${invoice.invoiceNumber}`,
        lines: [
          `${invoice.customer?.name ?? "A customer"} paid ${formatMoney(row.amount, row.currency)} online, exceeding the invoice total by ${formatMoney(overpaidBy, row.currency)}.`,
          "Refund the excess from the invoice page.",
        ],
        path: `/invoices/${invoice.id}`,
        actionLabel: "Open invoice",
      });
    } else {
      await notifyTeam({
        heading: `Payment received: ${formatMoney(row.amount, row.currency)} for ${invoice.invoiceNumber}`,
        lines: [
          `${invoice.customer?.name ?? "A customer"} paid online${invoicePaid ? " — invoice now paid in full" : " (part payment)"}.`,
        ],
        path: `/invoices/${invoice.id}`,
        actionLabel: "Open invoice",
      });
    }
  }
  return { settled: true as const, invoiceId: row.invoiceId, overpaidBy };
}

/** A failed attempt never overrides a capture: only a still-open row is marked failed. */
export async function markRazorpayAttemptFailed(orderId: string) {
  await db
    .update(payments)
    .set({ status: "failed" })
    .where(
      and(
        eq(payments.razorpayOrderId, orderId),
        eq(payments.status, "created"),
      ),
    );
}

/** Full refunds only — partial refunds arrive with the payments rework. */
export async function recordRazorpayRefund({
  razorpayPaymentId,
  refundedPaise,
}: {
  razorpayPaymentId: string;
  refundedPaise: number;
}) {
  const row = await db.query.payments.findFirst({
    where: and(
      eq(payments.razorpayPaymentId, razorpayPaymentId),
      eq(payments.status, "captured"),
    ),
  });
  if (!row || refundedPaise < toPaise(row.amount)) return;

  await db
    .update(payments)
    .set({ status: "refunded" })
    .where(eq(payments.id, row.id));
  await cancelOpenOrders(row.invoiceId);
  await reopenInvoiceIfUnderpaid(row.invoiceId);
  await logActivity(
    { userId: null, type: "system" },
    "invoice",
    row.invoiceId,
    "refunded",
    { razorpayPaymentId, amount: row.amount },
  );
}
