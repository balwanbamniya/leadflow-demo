"use server";

import { and, eq, inArray } from "drizzle-orm";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { customers, invoiceItems, invoices, payments } from "@/db/schema";
import { InvoiceSentEmail } from "@/emails/invoice-sent";
import { type ActionState, emailWarning } from "@/lib/action-state";
import { logActivity } from "@/lib/audit";
import { appUrl, getBusinessSettings, toEmailBrand } from "@/lib/business";
import { requireOwner } from "@/lib/dal";
import { computeTotals, roundMoney } from "@/lib/document-number";
import { sendEmail } from "@/lib/email";
import { formatDate, formatMoney } from "@/lib/format";
import { isPayableStatus } from "@/lib/invoice-state";
import { nextDocumentNumber } from "@/lib/numbering";
import {
  cancelOpenOrders,
  insertOfflinePaymentIfCovered,
  lockInvoice,
  markInvoicePaidIfSettled,
  reopenInvoiceIfUnderpaid,
} from "@/lib/payment-settlement";
import { capturedTotal } from "@/lib/payments";
import { getRazorpay, isRazorpayConfigured, toPaise } from "@/lib/razorpay";
import { sendInvoiceReminder, sendPaymentReceipt } from "@/lib/receipts";
import { addDaysToKey, parseBusinessDateTime, todayKey } from "@/lib/time";

const tags = {
  list: "invoices",
  detail: (id: string) => `invoice-${id}`,
};

const EMAIL_FAILED =
  "Invoice marked sent, but the email to the customer could not be delivered.";

async function deliverInvoiceEmail(
  invoice: {
    invoiceNumber: string;
    total: string;
    dueDate: string | null;
    publicToken: string;
  },
  customer: { name: string; email: string },
) {
  const settings = await getBusinessSettings();
  return sendEmail({
    to: customer.email,
    subject: `Invoice ${invoice.invoiceNumber} from ${settings.name}`,
    react: (
      <InvoiceSentEmail
        brand={toEmailBrand(settings)}
        customerName={customer.name}
        invoiceNumber={invoice.invoiceNumber}
        total={formatMoney(invoice.total, settings.currency)}
        dueDate={invoice.dueDate ? formatDate(invoice.dueDate) : null}
        invoiceUrl={appUrl(`/site/i/${invoice.publicToken}`)}
      />
    ),
  });
}

const lineItemSchema = z.object({
  description: z.string().trim().min(1),
  quantity: z.coerce.number().int().positive(),
  unitPrice: z.coerce.number().nonnegative(),
});

const invoiceSchema = z.object({
  customerId: z.string().uuid(),
  dueDate: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  taxRate: z.coerce.number().nonnegative().max(100).default(0),
  items: z
    .string()
    .transform((value) => JSON.parse(value))
    .pipe(z.array(lineItemSchema).min(1)),
});

export type InvoiceFormState = {
  errors?: Record<string, string[]>;
  ok?: boolean;
  invoiceId?: string;
};

export async function createInvoice(
  _prevState: InvoiceFormState,
  formData: FormData,
): Promise<InvoiceFormState> {
  const user_ = await requireOwner();

  const parsed = invoiceSchema.safeParse({
    customerId: formData.get("customerId"),
    dueDate: formData.get("dueDate") || undefined,
    notes: formData.get("notes") || undefined,
    taxRate: formData.get("taxRate") || 0,
    items: formData.get("items"),
  });
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const customer = await db.query.customers.findFirst({
    where: eq(customers.id, parsed.data.customerId),
  });
  if (!customer) return { errors: { customerId: ["Customer not found"] } };

  const { subtotal, tax, total } = computeTotals(
    parsed.data.items,
    parsed.data.taxRate,
  );
  const sendNow = formData.get("intent") === "send";
  const invoiceId = crypto.randomUUID();
  const invoiceNumber = await nextDocumentNumber("invoice");
  const dueDate = parsed.data.dueDate || null;

  // One batch, so an invoice never exists without its line items.
  const [[created]] = await db.batch([
    db
      .insert(invoices)
      .values({
        id: invoiceId,
        invoiceNumber,
        customerId: customer.id,
        subtotal: subtotal.toFixed(2),
        tax: tax.toFixed(2),
        total: total.toFixed(2),
        status: sendNow ? "sent" : "draft",
        sentAt: sendNow ? new Date() : null,
        currency: (await getBusinessSettings()).currency,
        dueDate,
        notes: parsed.data.notes,
      })
      .returning({ publicToken: invoices.publicToken }),
    db.insert(invoiceItems).values(
      parsed.data.items.map((item) => ({
        invoiceId,
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice.toFixed(2),
        total: roundMoney(item.quantity * item.unitPrice).toFixed(2),
      })),
    ),
  ]);

  await logActivity(user_.id, "invoice", invoiceId, "created");
  if (sendNow) {
    await logActivity(user_.id, "invoice", invoiceId, "sent");
    await deliverInvoiceEmail(
      {
        invoiceNumber,
        total: total.toFixed(2),
        dueDate,
        publicToken: created.publicToken,
      },
      customer,
    );
  }

  updateTag(tags.list);

  return { ok: true, invoiceId };
}

export async function sendInvoice(
  invoiceId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const user_ = await requireOwner();
  const parsed = z.string().uuid().safeParse(invoiceId);
  if (!parsed.success) return { error: "Invalid invoice." };

  // Conditional update: a double click can't send (and email) twice.
  const [invoice] = await db
    .update(invoices)
    .set({ status: "sent", sentAt: new Date() })
    .where(and(eq(invoices.id, parsed.data), eq(invoices.status, "draft")))
    .returning();
  if (!invoice) return { error: "Only draft invoices can be sent." };

  await logActivity(user_.id, "invoice", parsed.data, "sent");

  const customer = await db.query.customers.findFirst({
    where: eq(customers.id, invoice.customerId),
  });
  const sent = customer
    ? await deliverInvoiceEmail(invoice, customer)
    : { ok: false };

  updateTag(tags.list);
  updateTag(tags.detail(parsed.data));
  return { ok: true, warning: emailWarning(sent, EMAIL_FAILED) };
}

const recordPaymentSchema = z.object({
  invoiceId: z.string().uuid(),
  amount: z.coerce.number().positive("Enter an amount above zero"),
  method: z.enum(["upi", "bank_transfer", "card", "cash", "cheque", "other"]),
  reference: z
    .string()
    .trim()
    .max(80)
    .transform((value) => value || null),
  paidOn: z.iso.date("Pick the date it arrived"),
  note: z
    .string()
    .trim()
    .max(500)
    .transform((value) => value || null),
  sendReceipt: z.boolean(),
});

export type RecordPaymentState = {
  errors?: Record<string, string[]>;
  ok?: boolean;
  /** True when this payment cleared the balance and the invoice flipped to paid. */
  invoicePaid?: boolean;
};

/** Records an offline payment. Partial payments keep the invoice open until the balance is cleared. */
export async function markPaid(
  _prevState: RecordPaymentState,
  formData: FormData,
): Promise<RecordPaymentState> {
  const user_ = await requireOwner();

  const parsed = recordPaymentSchema.safeParse({
    invoiceId: formData.get("invoiceId"),
    amount: formData.get("amount"),
    method: formData.get("method"),
    reference: String(formData.get("reference") ?? ""),
    paidOn: formData.get("paidOn"),
    note: String(formData.get("note") ?? ""),
    sendReceipt: formData.get("sendReceipt") === "on",
  });
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }
  if (parsed.data.paidOn > todayKey()) {
    return { errors: { paidOn: ["That date is in the future"] } };
  }

  const invoice = await db.query.invoices.findFirst({
    where: eq(invoices.id, parsed.data.invoiceId),
    with: { payments: true },
  });
  if (!invoice || !isPayableStatus(invoice.status)) {
    return {
      errors: {
        form: ["Only sent or overdue invoices can take a payment."],
      },
    };
  }

  const balance = roundMoney(
    Number(invoice.total) - capturedTotal(invoice.payments),
  );
  const amount = roundMoney(parsed.data.amount);
  if (amount > balance) {
    return {
      errors: {
        amount: [
          `The balance due is ${balance.toFixed(2)} — enter that or less.`,
        ],
      },
    };
  }

  const [, inserted] = await db.batch([
    lockInvoice(invoice.id),
    insertOfflinePaymentIfCovered({
      invoiceId: invoice.id,
      amount: amount.toFixed(2),
      method: parsed.data.method,
      reference: parsed.data.reference,
      notes: parsed.data.note,
      // Midday on the stated day, so the business-timezone date never shifts.
      paidAt: parseBusinessDateTime(`${parsed.data.paidOn}T12:00`),
      recordedBy: user_.id,
    }),
  ]);
  const payment = inserted[0];
  if (!payment) {
    return {
      errors: {
        amount: [
          "This payment would exceed the remaining invoice balance. Please refresh and check.",
        ],
      },
    };
  }

  await cancelOpenOrders(invoice.id);
  const invoicePaid = await markInvoicePaidIfSettled(invoice.id);
  if (parsed.data.sendReceipt) await sendPaymentReceipt(payment.id);

  await logActivity(user_.id, "invoice", invoice.id, "payment_recorded", {
    amount,
    method: parsed.data.method,
    invoicePaid,
  });

  updateTag(tags.list);
  updateTag(tags.detail(invoice.id));

  return { ok: true, invoicePaid };
}

const refundSchema = z.object({
  paymentId: z.uuid(),
  reason: z
    .string()
    .trim()
    .max(300)
    .transform((value) => value || null),
});

/**
 * Refunds one payment in full. Online payments go back through Razorpay
 * (its refund.processed webhook then finds the row already refunded);
 * offline payments are marked refunded once the money has been returned.
 * The invoice reopens if it's no longer covered.
 */
export async function refundPayment(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user_ = await requireOwner();
  const parsed = refundSchema.safeParse({
    paymentId: formData.get("paymentId"),
    reason: String(formData.get("reason") ?? ""),
  });
  if (!parsed.success) return { error: "Invalid refund." };

  const payment = await db.query.payments.findFirst({
    where: and(
      eq(payments.id, parsed.data.paymentId),
      eq(payments.status, "captured"),
    ),
  });
  if (!payment) return { error: "Only received payments can be refunded." };

  if (payment.razorpayPaymentId) {
    if (!isRazorpayConfigured()) {
      return { error: "Razorpay isn't configured, so it can't refund online." };
    }
    try {
      await getRazorpay().payments.refund(payment.razorpayPaymentId, {
        amount: toPaise(payment.amount),
        notes: { reason: parsed.data.reason ?? "Refund" },
      });
    } catch (error) {
      console.error("Razorpay refund failed", error);
      return {
        error:
          "Razorpay didn't accept the refund. Check the payment in your Razorpay dashboard.",
      };
    }
  }

  const [refunded] = await db
    .update(payments)
    .set({
      status: "refunded",
      notes:
        [payment.notes, parsed.data.reason && `Refund: ${parsed.data.reason}`]
          .filter(Boolean)
          .join("\n") || null,
    })
    .where(and(eq(payments.id, payment.id), eq(payments.status, "captured")))
    .returning({ id: payments.id });
  if (!refunded) return { error: "This payment was already refunded." };

  await cancelOpenOrders(payment.invoiceId);
  await reopenInvoiceIfUnderpaid(payment.invoiceId);
  await logActivity(user_.id, "invoice", payment.invoiceId, "refunded", {
    amount: payment.amount,
    online: Boolean(payment.razorpayPaymentId),
    reason: parsed.data.reason,
  });

  updateTag(tags.list);
  updateTag(tags.detail(payment.invoiceId));
  return { ok: true };
}

export async function markOverdue(
  invoiceId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const user_ = await requireOwner();
  const parsed = z.string().uuid().safeParse(invoiceId);
  if (!parsed.success) return { error: "Invalid invoice." };

  const [invoice] = await db
    .update(invoices)
    .set({ status: "overdue" })
    .where(
      and(eq(invoices.id, parsed.data), inArray(invoices.status, ["sent"])),
    )
    .returning({ id: invoices.id });
  if (!invoice) return { error: "Only sent invoices can be marked overdue." };

  await logActivity(user_.id, "invoice", parsed.data, "marked_overdue");

  updateTag(tags.list);
  updateTag(tags.detail(parsed.data));
  return { ok: true };
}

function invoiceItemRows(
  invoiceId: string,
  items: z.infer<typeof lineItemSchema>[],
) {
  return items.map((item) => ({
    invoiceId,
    description: item.description,
    quantity: item.quantity,
    unitPrice: item.unitPrice.toFixed(2),
    total: roundMoney(item.quantity * item.unitPrice).toFixed(2),
  }));
}

/** Edits a draft; sent invoices are fixed records (void and re-issue instead). */
export async function updateInvoice(
  _prevState: InvoiceFormState,
  formData: FormData,
): Promise<InvoiceFormState> {
  const user_ = await requireOwner();
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { errors: { form: ["Invalid invoice"] } };

  const existing = await db.query.invoices.findFirst({
    where: eq(invoices.id, id.data),
  });
  if (!existing || existing.status !== "draft") {
    return { errors: { form: ["Only draft invoices can be edited"] } };
  }

  const parsed = invoiceSchema.safeParse({
    customerId: formData.get("customerId"),
    dueDate: formData.get("dueDate") || undefined,
    notes: formData.get("notes") || undefined,
    taxRate: formData.get("taxRate") || 0,
    items: formData.get("items"),
  });
  if (!parsed.success) return { errors: parsed.error.flatten().fieldErrors };

  const { subtotal, tax, total } = computeTotals(
    parsed.data.items,
    parsed.data.taxRate,
  );
  const sendNow = formData.get("intent") === "send";

  await db.batch([
    db
      .update(invoices)
      .set({
        customerId: parsed.data.customerId,
        subtotal: subtotal.toFixed(2),
        tax: tax.toFixed(2),
        total: total.toFixed(2),
        dueDate: parsed.data.dueDate || null,
        notes: parsed.data.notes,
        ...(sendNow ? { status: "sent" as const, sentAt: new Date() } : {}),
      })
      .where(and(eq(invoices.id, id.data), eq(invoices.status, "draft"))),
    db.delete(invoiceItems).where(eq(invoiceItems.invoiceId, id.data)),
    db.insert(invoiceItems).values(invoiceItemRows(id.data, parsed.data.items)),
  ]);

  await logActivity(user_.id, "invoice", id.data, sendNow ? "sent" : "updated");
  if (sendNow) {
    const customer = await db.query.customers.findFirst({
      where: eq(customers.id, parsed.data.customerId),
    });
    if (customer) {
      await deliverInvoiceEmail(
        {
          invoiceNumber: existing.invoiceNumber,
          total: total.toFixed(2),
          dueDate: parsed.data.dueDate || null,
          publicToken: existing.publicToken,
        },
        customer,
      );
    }
  }

  updateTag(tags.list);
  updateTag(tags.detail(id.data));
  return { ok: true, invoiceId: id.data };
}

/** Copies an invoice's customer and lines into a new draft, e.g. for repeat work. */
export async function duplicateInvoice(invoiceId: string) {
  const user_ = await requireOwner();
  const parsed = z.uuid().safeParse(invoiceId);
  if (!parsed.success) return;

  const source = await db.query.invoices.findFirst({
    where: eq(invoices.id, parsed.data),
    with: { items: true },
  });
  if (!source) return;

  const settings = await getBusinessSettings();
  const newId = crypto.randomUUID();
  await db.batch([
    db.insert(invoices).values({
      id: newId,
      invoiceNumber: await nextDocumentNumber("invoice"),
      customerId: source.customerId,
      subtotal: source.subtotal,
      tax: source.tax,
      total: source.total,
      status: "draft",
      currency: settings.currency,
      dueDate: addDaysToKey(todayKey(), settings.paymentTermsDays),
      notes: source.notes,
    }),
    db.insert(invoiceItems).values(
      source.items.map((item) => ({
        invoiceId: newId,
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        total: item.total,
      })),
    ),
  ]);
  await logActivity(user_.id, "invoice", newId, "created", {
    duplicatedFrom: source.invoiceNumber,
  });
  updateTag(tags.list);
  redirect(`/invoices/${newId}/edit`);
}

/** Drafts were never sent, so they can simply go. */
export async function deleteDraftInvoice(invoiceId: string) {
  const user_ = await requireOwner();
  const parsed = z.uuid().safeParse(invoiceId);
  if (!parsed.success) return;

  const [deleted] = await db
    .delete(invoices)
    .where(and(eq(invoices.id, parsed.data), eq(invoices.status, "draft")))
    .returning({ id: invoices.id, invoiceNumber: invoices.invoiceNumber });
  if (deleted) {
    await logActivity(user_.id, "invoice", deleted.id, "deleted", {
      invoiceNumber: deleted.invoiceNumber,
    });
  }
  updateTag(tags.list);
  redirect("/invoices");
}

/**
 * Voids a sent invoice (status "cancelled", shown as Void). Refuse while it
 * holds received payments — those must be refunded first so the books agree.
 */
export async function voidInvoice(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user_ = await requireOwner();
  const parsed = z
    .object({
      invoiceId: z.uuid(),
      reason: z.string().trim().min(1, "Say why it's being voided").max(300),
    })
    .safeParse({
      invoiceId: formData.get("invoiceId"),
      reason: String(formData.get("reason") ?? ""),
    });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid request." };
  }

  const invoice = await db.query.invoices.findFirst({
    where: eq(invoices.id, parsed.data.invoiceId),
    with: { payments: true },
  });
  if (!invoice || !isPayableStatus(invoice.status)) {
    return { error: "Only sent or overdue invoices can be voided." };
  }
  if (capturedTotal(invoice.payments) > 0) {
    return { error: "Refund the payments on this invoice before voiding it." };
  }

  await cancelOpenOrders(invoice.id);
  await db
    .update(invoices)
    .set({ status: "cancelled", voidReason: parsed.data.reason })
    .where(eq(invoices.id, invoice.id));
  await logActivity(user_.id, "invoice", invoice.id, "voided", {
    reason: parsed.data.reason,
  });
  updateTag(tags.list);
  updateTag(tags.detail(invoice.id));
  return { ok: true };
}

/** Sends the invoice email again — new contact, lost email, or a nudge with the pay link. */
export async function resendInvoice(
  invoiceId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const user_ = await requireOwner();
  const invoice = await db.query.invoices.findFirst({
    where: eq(invoices.id, invoiceId),
    with: { customer: true },
  });
  if (!invoice?.customer || !isPayableStatus(invoice.status)) {
    return { error: "Only sent or overdue invoices can be re-sent." };
  }
  const sent = await deliverInvoiceEmail(invoice, invoice.customer);
  if (!sent.ok) return { error: "The email could not be delivered." };
  await logActivity(user_.id, "invoice", invoice.id, "resent");
  return { ok: true };
}

/** A payment reminder on demand, outside the automatic schedule. */
export async function remindNow(
  invoiceId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const user_ = await requireOwner();
  const invoice = await db.query.invoices.findFirst({
    where: eq(invoices.id, invoiceId),
  });
  if (!invoice || !isPayableStatus(invoice.status)) {
    return { error: "Only sent or overdue invoices need reminders." };
  }
  const sent = await sendInvoiceReminder(
    invoice.id,
    invoice.status === "overdue" ? "overdue" : "manual",
  );
  if (!sent.ok) return { error: "The reminder could not be delivered." };
  await logActivity(user_.id, "invoice", invoice.id, "reminder_sent");
  updateTag(tags.detail(invoice.id));
  return { ok: true };
}
