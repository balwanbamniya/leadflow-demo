"use server";

import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import {
  conversations,
  customers,
  files,
  leadSource,
  leadStatus,
  leads,
  messages,
  notes,
  user,
} from "@/db/schema";
import { LeadFollowupEmail } from "@/emails/lead-followup";
import type { ActionState } from "@/lib/action-state";
import { logActivity } from "@/lib/audit";
import { getBusinessSettings, toEmailBrand } from "@/lib/business";
import { findCustomerByContact } from "@/lib/contacts";
import { customerEmailIs } from "@/lib/customer-profile";
import { requireOwner, requireStaff } from "@/lib/dal";
import { sendEmail } from "@/lib/email";
import { findDuplicates, markLeadResponded } from "@/lib/leads";
import { findScopedCustomer, findScopedLead, isOwner } from "@/lib/permissions";
import { toE164 } from "@/lib/phone";

const tags = {
  list: "leads",
  detail: (id: string) => `lead-${id}`,
};

const createLeadSchema = z.object({
  name: z.string().trim().min(1),
  email: z
    .string()
    .trim()
    .email()
    .transform((value) => value.toLowerCase()),
  phone: z.string().trim().optional(),
  company: z.string().trim().optional(),
  serviceRequested: z.string().trim().optional(),
  message: z.string().trim().optional(),
  source: z.enum(leadSource.enumValues).default("other"),
});

export type CreateLeadState = {
  errors?: Record<string, string[]>;
  ok?: boolean;
  /** Saved, but it looks like someone already on file. */
  warning?: string;
};

export async function createLead(
  _prevState: CreateLeadState,
  formData: FormData,
): Promise<CreateLeadState> {
  const user_ = await requireStaff();

  const parsed = createLeadSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    phone: formData.get("phone") || undefined,
    company: formData.get("company") || undefined,
    serviceRequested: formData.get("serviceRequested") || undefined,
    message: formData.get("message") || undefined,
    source: formData.get("source") || undefined,
  });
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const phoneE164 = toE164(parsed.data.phone);
  // Staff-created leads start as theirs; owners create unassigned leads.
  const [lead] = await db
    .insert(leads)
    .values({
      ...parsed.data,
      phoneE164,
      assignedTo: user_.role === "staff" ? user_.id : null,
    })
    .returning();
  await logActivity(user_.id, "lead", lead.id, "created");
  updateTag(tags.list);

  const duplicates = await findDuplicates({
    id: lead.id,
    email: lead.email,
    phoneE164,
  });
  const match = duplicates.customers[0] ?? duplicates.leads[0];
  return match
    ? {
        ok: true,
        warning: `Lead added — ${match.name} already has the same email or phone. Check the lead page before following up.`,
      }
    : { ok: true };
}

const updateLeadStatusSchema = z.object({
  leadId: z.string().uuid(),
  status: z.enum(leadStatus.enumValues),
});

export async function updateLeadStatus(
  leadId: string,
  status: string,
  lostReason?: string,
): Promise<ActionState> {
  const user_ = await requireStaff();
  const parsed = updateLeadStatusSchema.safeParse({ leadId, status });
  if (!parsed.success) return { error: "Invalid status." };

  const existing = await findScopedLead(user_, parsed.data.leadId);
  if (!existing) return { error: "Lead not found." };
  const reason = lostReason?.trim().slice(0, 300) || null;
  if (existing.status === parsed.data.status && !reason) return { ok: true };

  await db
    .update(leads)
    .set({
      status: parsed.data.status,
      // Why it was lost is kept until it's reopened.
      lostReason: parsed.data.status === "lost" ? reason : null,
    })
    .where(eq(leads.id, parsed.data.leadId));
  if (existing.status === "new") await markLeadResponded(existing.id);

  await logActivity(user_.id, "lead", parsed.data.leadId, "status_changed", {
    from: existing.status,
    to: parsed.data.status,
    ...(reason ? { reason } : {}),
  });

  updateTag(tags.list);
  updateTag(tags.detail(parsed.data.leadId));
  return { ok: true };
}

const assignLeadSchema = z.object({
  leadId: z.string().uuid(),
  /** Empty string unassigns. */
  userId: z.string(),
});

export async function assignLead(
  leadId: string,
  userId: string,
): Promise<ActionState> {
  const user_ = await requireOwner();
  const parsed = assignLeadSchema.safeParse({ leadId, userId });
  if (!parsed.success) return { error: "Invalid assignment." };

  const assigneeId = parsed.data.userId || null;
  if (assigneeId) {
    const assignee = await db.query.user.findFirst({
      where: and(
        eq(user.id, assigneeId),
        inArray(user.role, ["owner", "staff"]),
        isNull(user.deactivatedAt),
      ),
    });
    if (!assignee) return { error: "That team member doesn't exist." };
  }

  const [updated] = await db
    .update(leads)
    .set({ assignedTo: assigneeId })
    .where(eq(leads.id, parsed.data.leadId))
    .returning({ id: leads.id });
  if (!updated) return { error: "Lead not found." };

  await logActivity(
    user_.id,
    "lead",
    parsed.data.leadId,
    assigneeId ? "assigned" : "unassigned",
    { assignedTo: assigneeId },
  );

  updateTag(tags.list);
  updateTag(tags.detail(parsed.data.leadId));
  return { ok: true };
}

/** Staff pick up an unassigned lead; only succeeds while nobody else has it. */
export async function claimLead(
  leadId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const user_ = await requireStaff();
  const parsed = z.string().uuid().safeParse(leadId);
  if (!parsed.success) return { error: "Invalid lead." };

  const [claimed] = await db
    .update(leads)
    .set({ assignedTo: user_.id })
    .where(and(eq(leads.id, parsed.data), isNull(leads.assignedTo)))
    .returning({ id: leads.id });
  if (!claimed) return { error: "Someone else already has this lead." };

  await logActivity(user_.id, "lead", parsed.data, "claimed");
  updateTag(tags.list);
  updateTag(tags.detail(parsed.data));
  return { ok: true };
}

/**
 * Links the lead to a customer — an existing record with the same email if
 * there is one, so converting never duplicates a customer — and marks it won,
 * which is what the conversion-rate KPI counts.
 */
export async function convertToCustomer(leadId: string, formData?: FormData) {
  const user_ = await requireStaff();
  const parsedLeadId = z.string().uuid().safeParse(leadId);
  if (!parsedLeadId.success) return;

  const lead = await findScopedLead(user_, parsedLeadId.data);
  if (!lead || lead.customerId) return;

  // WhatsApp leads arrive without an email; the convert form asks for one.
  const typedEmail = z.email().safeParse(
    String(formData?.get("email") ?? "")
      .trim()
      .toLowerCase(),
  );
  const email = lead.email ?? (typedEmail.success ? typedEmail.data : null);
  if (!email) return;
  if (!lead.email) {
    await db.update(leads).set({ email }).where(eq(leads.id, lead.id));
  }

  const existingCustomer =
    (await db.query.customers.findFirst({
      where: customerEmailIs(email),
      orderBy: asc(customers.createdAt),
    })) ??
    (lead.phoneE164
      ? await findCustomerByContact({ phoneE164: lead.phoneE164 })
      : null);
  const customerId = existingCustomer?.id ?? crypto.randomUUID();

  // Guarded on customer_id IS NULL so a double submit can't convert twice.
  const linkLead = db
    .update(leads)
    .set({ customerId, status: "won" })
    .where(and(eq(leads.id, lead.id), isNull(leads.customerId)))
    .returning({ id: leads.id });

  const [linked] = existingCustomer
    ? await linkLead
    : (
        await db.batch([
          db.insert(customers).values({
            id: customerId,
            managedBy: lead.assignedTo ?? user_.id,
            name: lead.name,
            email,
            phone: lead.phone,
            phoneE164: lead.phoneE164,
            company: lead.company,
          }),
          linkLead,
        ])
      )[1];

  if (linked) {
    // Photos sent with the enquiry follow it onto the customer record.
    await db
      .update(files)
      .set({ customerId })
      .where(and(eq(files.leadId, lead.id), isNull(files.customerId)));
    // So do the WhatsApp/email threads, and their messages join the customer's history.
    const threads = await db
      .update(conversations)
      .set({ customerId })
      .where(eq(conversations.leadId, lead.id))
      .returning({ id: conversations.id });
    if (threads.length) {
      await db
        .update(messages)
        .set({ customerId })
        .where(
          inArray(
            messages.conversationId,
            threads.map((thread) => thread.id),
          ),
        );
    }
    await logActivity(user_.id, "lead", lead.id, "converted", {
      customerId,
      reusedCustomer: Boolean(existingCustomer),
    });
    if (!existingCustomer) {
      await logActivity(user_.id, "customer", customerId, "created", {
        fromLead: lead.id,
      });
    }
  }

  updateTag(tags.list);
  updateTag("customers");
  updateTag(tags.detail(lead.id));
  redirect(`/leads/${lead.id}`);
}

const sendFollowupSchema = z.object({
  leadId: z.string().uuid(),
  body: z.string().trim().min(1),
});

export async function sendLeadFollowupEmail(leadId: string, body: string) {
  const user_ = await requireStaff();

  const parsed = sendFollowupSchema.safeParse({ leadId, body });
  if (!parsed.success) return { error: "Invalid input" };

  const lead = await findScopedLead(user_, parsed.data.leadId);
  if (!lead) return { error: "Lead not found" };
  if (!lead.email) {
    return {
      error:
        "This lead has no email address — reply on WhatsApp from the inbox.",
    };
  }

  const settings = await getBusinessSettings();
  const sent = await sendEmail({
    to: lead.email,
    subject: `Following up on your enquiry — ${settings.name}`,
    react: (
      <LeadFollowupEmail
        brand={toEmailBrand(settings)}
        name={lead.name}
        body={parsed.data.body}
      />
    ),
  });
  if (!sent.ok) return { error: "The email could not be delivered." };

  await markLeadResponded(lead.id);
  await logActivity(user_.id, "lead", lead.id, "followup_email_sent");
  updateTag(tags.detail(lead.id));

  return { ok: true };
}

export async function deleteLead(leadId: string) {
  const user_ = await requireOwner();
  const parsedLeadId = z.string().uuid().safeParse(leadId);
  if (!parsedLeadId.success) return;

  const [deleted] = await db
    .delete(leads)
    .where(eq(leads.id, parsedLeadId.data))
    .returning({ id: leads.id, name: leads.name });
  if (deleted) {
    await logActivity(user_.id, "lead", deleted.id, "deleted", {
      name: deleted.name,
    });
  }

  updateTag(tags.list);
  redirect("/leads");
}

const updateLeadSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(120),
  email: z
    .union([z.literal(""), z.email("Enter a valid email")])
    .transform((value) => value.toLowerCase() || null),
  phone: z
    .string()
    .trim()
    .max(30)
    .transform((value) => value || null),
  company: z
    .string()
    .trim()
    .max(120)
    .transform((value) => value || null),
  serviceRequested: z
    .string()
    .trim()
    .max(200)
    .transform((value) => value || null),
  estimatedValue: z
    .union([z.literal(""), z.coerce.number().min(0).max(100_000_000)])
    .transform((value) => (value === "" ? null : value.toFixed(2))),
});

/** Edit a lead's contact details and expected value. */
export async function updateLead(
  leadId: string,
  _prevState: CreateLeadState,
  formData: FormData,
): Promise<CreateLeadState> {
  const user_ = await requireStaff();
  const lead = await findScopedLead(user_, leadId);
  if (!lead) return { errors: { form: ["Lead not found"] } };

  const parsed = updateLeadSchema.safeParse({
    name: formData.get("name"),
    email: String(formData.get("email") ?? "").trim(),
    phone: String(formData.get("phone") ?? ""),
    company: String(formData.get("company") ?? ""),
    serviceRequested: String(formData.get("serviceRequested") ?? ""),
    estimatedValue: String(formData.get("estimatedValue") ?? "").trim(),
  });
  if (!parsed.success) {
    return {
      errors: z.flattenError(parsed.error).fieldErrors as Record<
        string,
        string[]
      >,
    };
  }
  const phoneE164 = toE164(parsed.data.phone);
  if (parsed.data.phone && !phoneE164) {
    return { errors: { phone: ["Enter a valid phone number"] } };
  }

  await db
    .update(leads)
    .set({ ...parsed.data, phoneE164 })
    .where(eq(leads.id, lead.id));
  await logActivity(user_.id, "lead", lead.id, "updated");
  updateTag(tags.list);
  updateTag(tags.detail(lead.id));
  return { ok: true };
}

const noteSchema = z.object({
  body: z.string().trim().min(1, "Write the note first").max(5000),
});

/** An internal note on a lead (or a customer), newest first on the page. */
export async function addNote(
  target: { leadId?: string; customerId?: string },
  _prevState: CreateLeadState,
  formData: FormData,
): Promise<CreateLeadState> {
  const user_ = await requireStaff();
  const parsed = noteSchema.safeParse({ body: formData.get("body") });
  if (!parsed.success) {
    return { errors: { body: [parsed.error.issues[0]?.message ?? "Invalid"] } };
  }
  if (target.leadId) {
    if (!(await findScopedLead(user_, target.leadId))) {
      return { errors: { body: ["Lead not found"] } };
    }
  } else if (target.customerId) {
    if (!(await findScopedCustomer(user_, target.customerId))) {
      return { errors: { body: ["Customer not found"] } };
    }
  } else {
    return { errors: { body: ["Nothing to attach the note to"] } };
  }

  await db.insert(notes).values({
    leadId: target.leadId ?? null,
    customerId: target.customerId ?? null,
    authorId: user_.id,
    body: parsed.data.body,
  });
  if (target.leadId) updateTag(tags.detail(target.leadId));
  if (target.customerId) updateTag(`customer-${target.customerId}`);
  return { ok: true };
}

/** Authors remove their own notes; owners can remove any. */
export async function deleteNote(
  noteId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const user_ = await requireStaff();
  const parsed = z.uuid().safeParse(noteId);
  if (!parsed.success) return { error: "Note not found." };
  const [deleted] = await db
    .delete(notes)
    .where(
      and(
        eq(notes.id, parsed.data),
        isOwner(user_) ? undefined : eq(notes.authorId, user_.id),
      ),
    )
    .returning({ leadId: notes.leadId, customerId: notes.customerId });
  if (!deleted) return { error: "You can only delete your own notes." };
  if (deleted.leadId) updateTag(tags.detail(deleted.leadId));
  if (deleted.customerId) updateTag(`customer-${deleted.customerId}`);
  return { ok: true };
}
