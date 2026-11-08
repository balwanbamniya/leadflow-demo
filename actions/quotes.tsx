"use server";

import { and, eq } from "drizzle-orm";
import { updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  customers,
  invoiceItems,
  invoices,
  quoteItems,
  quotes,
} from "@/db/schema";
import { QuoteSentEmail } from "@/emails/quote-sent";
import { type ActionState, emailWarning } from "@/lib/action-state";
import { logActivity } from "@/lib/audit";
import { appUrl, getBusinessSettings, toEmailBrand } from "@/lib/business";
import { requireOwner, requireStaff } from "@/lib/dal";
import { isUniqueViolation } from "@/lib/db-errors";
import { computeTotals, roundMoney } from "@/lib/document-number";
import { sendEmail } from "@/lib/email";
import { formatDate, formatMoney } from "@/lib/format";
import { nextDocumentNumber } from "@/lib/numbering";
import { findScopedCustomer, findScopedQuote } from "@/lib/permissions";
import { addDaysToKey, todayKey } from "@/lib/time";

const tags = {
  list: "quotes",
  detail: (id: string) => `quote-${id}`,
};

const EMAIL_FAILED =
  "Quote marked sent, but the email to the customer could not be delivered.";

async function deliverQuoteEmail(
  quote: {
    quoteNumber: string;
    total: string;
    validUntil: string | null;
    publicToken: string;
  },
  customer: { name: string; email: string },
) {
  const settings = await getBusinessSettings();
  return sendEmail({
    to: customer.email,
    subject: `Quote ${quote.quoteNumber} from ${settings.name}`,
    react: (
      <QuoteSentEmail
        brand={toEmailBrand(settings)}
        customerName={customer.name}
        quoteNumber={quote.quoteNumber}
        total={formatMoney(quote.total, settings.currency)}
        validUntil={quote.validUntil ? formatDate(quote.validUntil) : null}
        quoteUrl={appUrl(`/site/q/${quote.publicToken}`)}
      />
    ),
  });
}

const lineItemSchema = z.object({
  description: z.string().trim().min(1),
  quantity: z.coerce.number().int().positive(),
  unitPrice: z.coerce.number().nonnegative(),
});

const quoteSchema = z.object({
  customerId: z.string().uuid(),
  validUntil: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  taxRate: z.coerce.number().nonnegative().max(100).default(0),
  items: z
    .string()
    .transform((value) => JSON.parse(value))
    .pipe(z.array(lineItemSchema).min(1)),
});

function lineItemRows(
  quoteId: string,
  items: z.infer<typeof lineItemSchema>[],
) {
  return items.map((item) => ({
    quoteId,
    description: item.description,
    quantity: item.quantity,
    unitPrice: item.unitPrice.toFixed(2),
    total: roundMoney(item.quantity * item.unitPrice).toFixed(2),
  }));
}

export type QuoteFormState = {
  errors?: Record<string, string[]>;
  ok?: boolean;
  quoteId?: string;
};

export async function createQuote(
  _prevState: QuoteFormState,
  formData: FormData,
): Promise<QuoteFormState> {
  const user_ = await requireStaff();

  const parsed = quoteSchema.safeParse({
    customerId: formData.get("customerId"),
    validUntil: formData.get("validUntil") || undefined,
    notes: formData.get("notes") || undefined,
    taxRate: formData.get("taxRate") || 0,
    items: formData.get("items"),
  });
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const customer = await findScopedCustomer(user_, parsed.data.customerId);
  if (!customer) return { errors: { customerId: ["Customer not found"] } };

  const { subtotal, tax, total } = computeTotals(
    parsed.data.items,
    parsed.data.taxRate,
  );
  const sendNow = formData.get("intent") === "send";
  const quoteId = crypto.randomUUID();
  const quoteNumber = await nextDocumentNumber("quote");
  const validUntil = parsed.data.validUntil || null;

  // One batch, so a quote never exists without its line items.
  const [[created]] = await db.batch([
    db
      .insert(quotes)
      .values({
        id: quoteId,
        quoteNumber,
        customerId: customer.id,
        subtotal: subtotal.toFixed(2),
        tax: tax.toFixed(2),
        total: total.toFixed(2),
        status: sendNow ? "sent" : "draft",
        currency: (await getBusinessSettings()).currency,
        validUntil,
        notes: parsed.data.notes,
      })
      .returning({ publicToken: quotes.publicToken }),
    db.insert(quoteItems).values(lineItemRows(quoteId, parsed.data.items)),
  ]);

  await logActivity(user_.id, "quote", quoteId, "created");
  if (sendNow) {
    await logActivity(user_.id, "quote", quoteId, "sent");
    await deliverQuoteEmail(
      {
        quoteNumber,
        total: total.toFixed(2),
        validUntil,
        publicToken: created.publicToken,
      },
      customer,
    );
  }

  updateTag(tags.list);

  return { ok: true, quoteId };
}

export async function updateQuote(
  _prevState: QuoteFormState,
  formData: FormData,
): Promise<QuoteFormState> {
  const user_ = await requireStaff();

  const id = String(formData.get("id") ?? "");
  if (!z.string().uuid().safeParse(id).success) {
    return { errors: { id: ["Invalid quote"] } };
  }

  const existing = await findScopedQuote(user_, id);
  if (!existing || existing.status !== "draft") {
    return { errors: { id: ["Only draft quotes can be edited"] } };
  }

  const parsed = quoteSchema.safeParse({
    customerId: formData.get("customerId"),
    validUntil: formData.get("validUntil") || undefined,
    notes: formData.get("notes") || undefined,
    taxRate: formData.get("taxRate") || 0,
    items: formData.get("items"),
  });
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  if (!(await findScopedCustomer(user_, parsed.data.customerId))) {
    return { errors: { customerId: ["Customer not found"] } };
  }

  const { subtotal, tax, total } = computeTotals(
    parsed.data.items,
    parsed.data.taxRate,
  );

  await db.batch([
    db
      .update(quotes)
      .set({
        customerId: parsed.data.customerId,
        subtotal: subtotal.toFixed(2),
        tax: tax.toFixed(2),
        total: total.toFixed(2),
        validUntil: parsed.data.validUntil || null,
        notes: parsed.data.notes,
      })
      .where(eq(quotes.id, id)),
    db.delete(quoteItems).where(eq(quoteItems.quoteId, id)),
    db.insert(quoteItems).values(lineItemRows(id, parsed.data.items)),
  ]);

  await logActivity(user_.id, "quote", id, "updated");
  updateTag(tags.list);
  updateTag(tags.detail(id));

  return { ok: true, quoteId: id };
}

export async function sendQuote(
  quoteId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const user_ = await requireStaff();
  const parsed = z.string().uuid().safeParse(quoteId);
  if (!parsed.success) return { error: "Invalid quote." };

  if (!(await findScopedQuote(user_, parsed.data))) {
    return { error: "Quote not found." };
  }

  // Conditional update: a double click can't send (and email) twice.
  const [quote] = await db
    .update(quotes)
    .set({ status: "sent" })
    .where(and(eq(quotes.id, parsed.data), eq(quotes.status, "draft")))
    .returning();
  if (!quote) return { error: "Only draft quotes can be sent." };

  await logActivity(user_.id, "quote", parsed.data, "sent");

  const customer = await db.query.customers.findFirst({
    where: eq(customers.id, quote.customerId),
  });
  const sent = customer
    ? await deliverQuoteEmail(quote, customer)
    : { ok: false };

  updateTag(tags.list);
  updateTag(tags.detail(parsed.data));
  return { ok: true, warning: emailWarning(sent, EMAIL_FAILED) };
}

/** Moves a sent quote to accepted/rejected; only a still-sent quote changes. */
async function resolveSentQuote(
  quoteId: string,
  outcome: "accepted" | "rejected",
): Promise<ActionState> {
  const user_ = await requireStaff();
  const parsed = z.string().uuid().safeParse(quoteId);
  if (!parsed.success) return { error: "Invalid quote." };

  const quote = await findScopedQuote(user_, parsed.data);
  if (!quote || quote.status !== "sent") {
    return { error: `Only sent quotes can be ${outcome}.` };
  }
  if (
    outcome === "accepted" &&
    quote.validUntil &&
    quote.validUntil < todayKey()
  ) {
    return { error: "This quote has expired — send a revised quote instead." };
  }

  const [updated] = await db
    .update(quotes)
    .set({ status: outcome })
    .where(and(eq(quotes.id, parsed.data), eq(quotes.status, "sent")))
    .returning({ id: quotes.id });
  if (!updated) return { error: `Only sent quotes can be ${outcome}.` };

  await logActivity(user_.id, "quote", parsed.data, outcome);

  updateTag(tags.list);
  updateTag(tags.detail(parsed.data));
  return { ok: true };
}

export async function acceptQuote(
  quoteId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  return resolveSentQuote(quoteId, "accepted");
}

export async function rejectQuote(
  quoteId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  return resolveSentQuote(quoteId, "rejected");
}

export async function convertQuoteToInvoice(
  quoteId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  // Invoicing is owner-only; staff quote, the owner bills.
  const user_ = await requireOwner();
  const parsed = z.string().uuid().safeParse(quoteId);
  if (!parsed.success) return { error: "Invalid quote." };

  const quote = await db.query.quotes.findFirst({
    where: eq(quotes.id, parsed.data),
    with: { items: true, invoice: true },
  });
  if (!quote || quote.status !== "accepted") {
    return { error: "Only accepted quotes can be converted to an invoice." };
  }
  if (quote.invoice) return { error: "This quote already has an invoice." };

  const invoiceId = crypto.randomUUID();
  const invoiceNumber = await nextDocumentNumber("invoice");
  const { paymentTermsDays } = await getBusinessSettings();

  try {
    // One batch, so an invoice never exists without its line items. The
    // unique index on invoices.quote_id stops a concurrent second conversion.
    await db.batch([
      db.insert(invoices).values({
        id: invoiceId,
        invoiceNumber,
        customerId: quote.customerId,
        quoteId: quote.id,
        subtotal: quote.subtotal,
        tax: quote.tax,
        total: quote.total,
        status: "draft",
        currency: quote.currency,
        dueDate: addDaysToKey(todayKey(), paymentTermsDays),
        notes: quote.notes,
      }),
      ...(quote.items.length > 0
        ? [
            db.insert(invoiceItems).values(
              quote.items.map((item) => ({
                invoiceId,
                description: item.description,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                total: item.total,
              })),
            ),
          ]
        : []),
    ]);
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { error: "This quote already has an invoice." };
    }
    throw error;
  }

  await logActivity(user_.id, "quote", parsed.data, "converted_to_invoice", {
    invoiceId,
  });
  await logActivity(user_.id, "invoice", invoiceId, "created", {
    fromQuote: quote.quoteNumber,
  });

  updateTag(tags.detail(parsed.data));
  updateTag("invoices");
  return { ok: true };
}
