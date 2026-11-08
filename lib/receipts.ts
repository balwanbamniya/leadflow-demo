import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { createElement } from "react";
import { db } from "@/db";
import { invoices, payments } from "@/db/schema";
import {
  InvoiceReminderEmail,
  type ReminderKind,
} from "@/emails/invoice-reminder";
import { PaymentReceiptEmail } from "@/emails/payment-receipt";
import { appUrl, getBusinessSettings, toEmailBrand } from "@/lib/business";
import { sendEmail } from "@/lib/email";
import { formatDate, formatMoney } from "@/lib/format";
import { capturedTotal } from "@/lib/payments";
import { paymentMethodLabels } from "@/lib/status-maps";

/**
 * Emails the customer a receipt for one payment, at most once: the row is
 * claimed by setting receiptSentAt before sending (released again if the
 * send fails), so the verify call and webhook can both call this safely.
 */
export async function sendPaymentReceipt(paymentId: string) {
  const [claimed] = await db
    .update(payments)
    .set({ receiptSentAt: new Date() })
    .where(
      and(
        eq(payments.id, paymentId),
        eq(payments.status, "captured"),
        isNull(payments.receiptSentAt),
      ),
    )
    .returning({ id: payments.id });
  if (!claimed) return { ok: true, skipped: true };

  const payment = await db.query.payments.findFirst({
    where: eq(payments.id, paymentId),
    with: { invoice: { with: { customer: true, payments: true } } },
  });
  // Receipts are transactional, so they ignore the marketing-style
  // email-updates preference.
  const invoice = payment?.invoice;
  if (!payment || !invoice?.customer) return { ok: false };

  const settings = await getBusinessSettings();
  const balance = Number(invoice.total) - capturedTotal(invoice.payments);
  const sent = await sendEmail({
    to: invoice.customer.email,
    subject: `Receipt for ${invoice.invoiceNumber} — ${settings.name}`,
    react: createElement(PaymentReceiptEmail, {
      brand: toEmailBrand(settings),
      customerName: invoice.customer.name,
      invoiceNumber: invoice.invoiceNumber,
      amount: formatMoney(payment.amount, payment.currency),
      paidOn: formatDate(payment.paidAt ?? payment.createdAt),
      method: paymentMethodLabels[payment.method] ?? payment.method,
      reference: payment.reference ?? payment.razorpayPaymentId,
      balance: balance > 0.004 ? formatMoney(balance, invoice.currency) : null,
      receiptUrl: appUrl(`/site/i/${invoice.publicToken}/receipt`),
    }),
  });
  if (!sent.ok) {
    await db
      .update(payments)
      .set({ receiptSentAt: null })
      .where(eq(payments.id, paymentId));
  }
  return sent;
}

/** Sends one payment reminder and records it, so the daily schedule moves on. */
export async function sendInvoiceReminder(
  invoiceId: string,
  kind: ReminderKind,
) {
  const invoice = await db.query.invoices.findFirst({
    where: eq(invoices.id, invoiceId),
    with: { customer: true, payments: true },
  });
  if (!invoice?.customer) return { ok: false, error: "No customer email" };

  const settings = await getBusinessSettings();
  const balance = Number(invoice.total) - capturedTotal(invoice.payments);
  const sent = await sendEmail({
    to: invoice.customer.email,
    subject:
      kind === "overdue"
        ? `Overdue: invoice ${invoice.invoiceNumber} — ${settings.name}`
        : `Reminder: invoice ${invoice.invoiceNumber} — ${settings.name}`,
    react: createElement(InvoiceReminderEmail, {
      brand: toEmailBrand(settings),
      kind,
      customerName: invoice.customer.name,
      invoiceNumber: invoice.invoiceNumber,
      balance: formatMoney(balance, invoice.currency),
      dueDate: invoice.dueDate ? formatDate(invoice.dueDate) : null,
      invoiceUrl: appUrl(`/site/i/${invoice.publicToken}`),
    }),
  });
  if (sent.ok) {
    await db
      .update(invoices)
      .set({
        reminderCount: invoice.reminderCount + 1,
        lastReminderAt: new Date(),
      })
      .where(eq(invoices.id, invoice.id));
  }
  return sent;
}
