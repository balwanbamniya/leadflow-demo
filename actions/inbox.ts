"use server";

import { and, asc, eq } from "drizzle-orm";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import {
  conversations,
  invoices,
  leads,
  messageTemplates,
  quotes,
  user,
} from "@/db/schema";
import type { ActionState, FormState } from "@/lib/action-state";
import { appUrl } from "@/lib/business";
import { requireOwner, requireStaff } from "@/lib/dal";
import { deliverMessage, getOrCreateConversation } from "@/lib/inbox/outbound";
import { variablesFor } from "@/lib/inbox/variables";
import { markLeadResponded } from "@/lib/leads";
import {
  can,
  findScopedConversation,
  findScopedCustomer,
  findScopedLead,
  invoiceScope,
  isOwner,
  quoteScope,
  scoped,
} from "@/lib/permissions";
import { toE164 } from "@/lib/phone";

const INBOX_TAG = "inbox";

const replySchema = z.object({
  body: z.string().trim().max(4000),
  templateId: z
    .uuid()
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

/** A reply on the conversation's own channel. Replying to an unassigned thread claims it. */
export async function sendReply(
  conversationId: string,
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const viewer = await requireStaff();
  const conversation = await findScopedConversation(viewer, conversationId);
  if (!conversation) return { error: "Conversation not found." };

  const parsed = replySchema.safeParse({
    body: String(formData.get("body") ?? ""),
    templateId: String(formData.get("templateId") ?? ""),
  });
  if (!parsed.success) return { error: "That message is too long." };

  const template = parsed.data.templateId
    ? ((await db.query.messageTemplates.findFirst({
        where: eq(messageTemplates.id, parsed.data.templateId),
      })) ?? null)
    : null;
  const body = parsed.data.body || template?.body || "";

  const result = await deliverMessage(conversation, {
    body,
    template,
    variables: await variablesFor(conversation),
    senderId: viewer.id,
  });

  if (result.ok) await markLeadResponded(conversation.leadId);
  if (!conversation.assignedTo) {
    await db
      .update(conversations)
      .set({ assignedTo: viewer.id })
      .where(eq(conversations.id, conversation.id));
  }
  updateTag(INBOX_TAG);
  if (!result.ok) return { error: result.error };
  return { ok: true };
}

export async function markConversationRead(conversationId: string) {
  const viewer = await requireStaff();
  const conversation = await findScopedConversation(viewer, conversationId);
  if (!conversation || conversation.unreadCount === 0) return;
  await db
    .update(conversations)
    .set({ unreadCount: 0 })
    .where(eq(conversations.id, conversation.id));
  updateTag(INBOX_TAG);
}

const statusSchema = z.enum(conversations.status.enumValues);

export async function setConversationStatus(
  conversationId: string,
  status: string,
): Promise<ActionState> {
  const viewer = await requireStaff();
  const parsed = statusSchema.safeParse(status);
  if (!parsed.success) return { error: "Unknown status." };
  const conversation = await findScopedConversation(viewer, conversationId);
  if (!conversation) return { error: "Conversation not found." };
  await db
    .update(conversations)
    .set({ status: parsed.data })
    .where(eq(conversations.id, conversation.id));
  updateTag(INBOX_TAG);
  return { ok: true };
}

/** Owners hand threads to anyone (or nobody); staff can only take an unassigned one. */
export async function assignConversation(
  conversationId: string,
  assigneeId: string | null,
): Promise<ActionState> {
  const viewer = await requireStaff();
  const conversation = await findScopedConversation(viewer, conversationId);
  if (!conversation) return { error: "Conversation not found." };

  if (!isOwner(viewer)) {
    if (assigneeId !== viewer.id || conversation.assignedTo) {
      return { error: "Only the owner can reassign conversations." };
    }
  }
  if (assigneeId) {
    const assignee = await db.query.user.findFirst({
      where: eq(user.id, assigneeId),
      columns: { role: true, deactivatedAt: true },
    });
    if (
      !assignee ||
      assignee.deactivatedAt ||
      (assignee.role !== "owner" && assignee.role !== "staff")
    ) {
      return { error: "Pick an active team member." };
    }
  }
  await db
    .update(conversations)
    .set({ assignedTo: assigneeId })
    .where(eq(conversations.id, conversation.id));
  // The lead follows the conversation, so the pipeline shows the same owner.
  if (conversation.leadId && assigneeId) {
    await db
      .update(leads)
      .set({ assignedTo: assigneeId })
      .where(eq(leads.id, conversation.leadId));
  }
  updateTag(INBOX_TAG);
  return { ok: true };
}

const startSchema = z.object({
  channel: z.enum(["whatsapp", "email", "portal"]),
  customerId: z.uuid().optional(),
  leadId: z.uuid().optional(),
});

/** "Message on WhatsApp / by email" from a customer or lead page: opens (or creates) the thread. */
export async function startConversation(formData: FormData) {
  const viewer = await requireStaff();
  const parsed = startSchema.safeParse({
    channel: formData.get("channel"),
    customerId: formData.get("customerId") || undefined,
    leadId: formData.get("leadId") || undefined,
  });
  if (!parsed.success) return;
  const { channel } = parsed.data;

  const customer = parsed.data.customerId
    ? await findScopedCustomer(viewer, parsed.data.customerId)
    : null;
  const lead =
    !customer && parsed.data.leadId
      ? await findScopedLead(viewer, parsed.data.leadId)
      : null;
  const contact = customer ?? lead;
  if (!contact) return;

  const phone = contact.phoneE164 ?? toE164(contact.phone);
  const externalKey =
    channel === "whatsapp"
      ? phone
      : channel === "email"
        ? contact.email?.toLowerCase()
        : customer?.id;
  if (!externalKey) return;

  const conversation = await getOrCreateConversation({
    channel,
    externalKey,
    contactName: contact.name,
    customerId: customer?.id ?? lead?.customerId ?? null,
    leadId: lead?.id ?? null,
    assignedTo: viewer.id,
  });
  redirect(`/inbox/${conversation.id}`);
}

const documentKinds = {
  quote: "quote_link",
  invoice: "invoice_link",
  booking: "booking_link",
} as const;

/**
 * "Send on WhatsApp" for a quote, invoice or booking link. Inside the 24-hour
 * window it's a normal message; outside it, the matching template must be
 * linked to an approved Meta template.
 */
export async function sendLinkOnWhatsApp(
  kind: keyof typeof documentKinds,
  id: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const viewer = await requireStaff();
  const parsedId = z.uuid().safeParse(id);
  if (!parsedId.success) return { error: "Not found." };

  let customerId: string | null = null;
  let link: string | null = null;
  if (kind === "quote") {
    const quote = await db.query.quotes.findFirst({
      where: scoped(eq(quotes.id, parsedId.data), quoteScope(viewer)),
    });
    customerId = quote?.customerId ?? null;
    link = quote ? appUrl(`/site/q/${quote.publicToken}`) : null;
  } else if (kind === "invoice") {
    if (!can.manageInvoices(viewer)) {
      return {
        error: "Only the business owner can send invoice payment links.",
      };
    }
    const invoice = await db.query.invoices.findFirst({
      where: scoped(eq(invoices.id, parsedId.data), invoiceScope(viewer)),
    });
    customerId = invoice?.customerId ?? null;
    link = invoice ? appUrl(`/site/i/${invoice.publicToken}`) : null;
  } else {
    customerId = parsedId.data;
    link = appUrl("/site/book?ref=whatsapp");
  }
  if (!customerId || !link) return { error: "Not found." };

  const customer = await findScopedCustomer(viewer, customerId);
  if (!customer) return { error: "Customer not found." };
  const phone = customer.phoneE164 ?? toE164(customer.phone);
  if (!phone) {
    return { error: `${customer.name} has no valid mobile number on file.` };
  }

  const template =
    (await db.query.messageTemplates.findFirst({
      where: and(
        eq(messageTemplates.key, documentKinds[kind]),
        eq(messageTemplates.isActive, true),
      ),
    })) ?? null;
  if (!template) return { error: "The message template for this is missing." };

  const conversation = await getOrCreateConversation({
    channel: "whatsapp",
    externalKey: phone,
    contactName: customer.name,
    customerId: customer.id,
    assignedTo: viewer.id,
  });
  const variables = await variablesFor(conversation);
  if (kind === "quote") variables.quote_link = link;
  if (kind === "invoice") variables.pay_link = link;
  if (kind === "booking") variables.booking_link = link;

  const result = await deliverMessage(conversation, {
    body: template.body,
    template,
    variables,
    senderId: viewer.id,
  });
  updateTag(INBOX_TAG);
  if (!result.ok) return { error: result.error };
  return { ok: true };
}

// ─── Settings → Inbox (owner) ────────────────────────────────────────────

const templateSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, "Name it").max(80),
  body: z.string().trim().min(1, "Write the message").max(1000),
  whatsappTemplateName: z
    .string()
    .trim()
    .regex(/^$|^[a-z0-9_]{1,512}$/, "Lowercase letters, digits and _ only")
    .transform((value) => value || null),
  whatsappLanguage: z
    .string()
    .trim()
    .regex(/^[a-z]{2,3}(_[A-Z]{2})?$/, "e.g. en or en_US"),
});

export async function saveMessageTemplate(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireOwner();
  const parsed = templateSchema.safeParse({
    id: formData.get("id") || undefined,
    name: formData.get("name"),
    body: formData.get("body"),
    whatsappTemplateName: String(formData.get("whatsappTemplateName") ?? ""),
    whatsappLanguage: String(formData.get("whatsappLanguage") || "en"),
  });
  if (!parsed.success) {
    return {
      errors: z.flattenError(parsed.error).fieldErrors as Record<
        string,
        string[]
      >,
    };
  }
  const { id, ...values } = parsed.data;
  if (id) {
    await db
      .update(messageTemplates)
      .set(values)
      .where(eq(messageTemplates.id, id));
  } else {
    const last = await db.query.messageTemplates.findMany({
      orderBy: asc(messageTemplates.sortOrder),
      columns: { sortOrder: true },
    });
    await db.insert(messageTemplates).values({
      ...values,
      sortOrder: (last.at(-1)?.sortOrder ?? 0) + 1,
    });
  }
  updateTag(INBOX_TAG);
  return { ok: true };
}

/** Built-in templates (with a key) power "Send on WhatsApp", so they're switched off rather than deleted. */
export async function deleteMessageTemplate(
  templateId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  await requireOwner();
  const template = await db.query.messageTemplates.findFirst({
    where: eq(messageTemplates.id, templateId),
  });
  if (!template) return { error: "Template not found." };
  if (template.key) {
    await db
      .update(messageTemplates)
      .set({ isActive: !template.isActive })
      .where(eq(messageTemplates.id, template.id));
  } else {
    await db
      .delete(messageTemplates)
      .where(eq(messageTemplates.id, template.id));
  }
  updateTag(INBOX_TAG);
  return { ok: true };
}
