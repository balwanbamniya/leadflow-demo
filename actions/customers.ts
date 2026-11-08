"use server";

import { eq } from "drizzle-orm";
import { updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { customers } from "@/db/schema";
import type { ActionState } from "@/lib/action-state";
import { logActivity } from "@/lib/audit";
import { requireRole } from "@/lib/dal";
import { customerScope, scoped } from "@/lib/permissions";
import { toE164 } from "@/lib/phone";

const tags = {
  list: "customers",
  detail: (id: string) => `customer-${id}`,
};

const customerSchema = z.object({
  name: z.string().trim().min(1),
  email: z
    .string()
    .trim()
    .email()
    .transform((value) => value.toLowerCase()),
  phone: z.string().trim().optional(),
  company: z.string().trim().optional(),
  address: z.string().trim().optional(),
  notes: z.string().trim().optional(),
});

export type CustomerFormState = {
  errors?: Record<string, string[]>;
  ok?: boolean;
};

export async function createCustomer(
  _prevState: CustomerFormState,
  formData: FormData,
): Promise<CustomerFormState> {
  const user_ = await requireRole("owner", "staff");

  const parsed = customerSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    phone: formData.get("phone") || undefined,
    company: formData.get("company") || undefined,
    address: formData.get("address") || undefined,
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }
  const phoneE164 = toE164(parsed.data.phone);
  if (parsed.data.phone && !phoneE164) {
    return { errors: { phone: ["Enter a valid phone number"] } };
  }

  const [customer] = await db
    .insert(customers)
    .values({ ...parsed.data, phoneE164, managedBy: user_.id })
    .returning();

  await logActivity(user_.id, "customer", customer.id, "created");
  updateTag(tags.list);

  return { ok: true };
}

export async function updateCustomer(
  _prevState: CustomerFormState,
  formData: FormData,
): Promise<CustomerFormState> {
  const user_ = await requireRole("owner", "staff");

  const id = String(formData.get("id") ?? "");
  const idParsed = z.string().uuid().safeParse(id);
  if (!idParsed.success) {
    return { errors: { id: ["Invalid customer"] } };
  }

  const parsed = customerSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    phone: formData.get("phone") || undefined,
    company: formData.get("company") || undefined,
    address: formData.get("address") || undefined,
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }
  const phoneE164 = toE164(parsed.data.phone);
  if (parsed.data.phone && !phoneE164) {
    return { errors: { phone: ["Enter a valid phone number"] } };
  }

  const [updated] = await db
    .update(customers)
    .set({
      ...parsed.data,
      phone: parsed.data.phone ?? null,
      phoneE164,
      company: parsed.data.company ?? null,
      address: parsed.data.address ?? null,
      notes: parsed.data.notes ?? null,
    })
    .where(scoped(eq(customers.id, idParsed.data), customerScope(user_)))
    .returning({ id: customers.id });
  if (!updated) return { errors: { id: ["Customer not found"] } };

  await logActivity(user_.id, "customer", idParsed.data, "updated");
  updateTag(tags.list);
  updateTag(tags.detail(idParsed.data));

  return { ok: true };
}

/** Archived customers leave lists and pickers but keep every quote, invoice and booking. */
export async function setCustomerArchived(
  customerId: string,
  archived: boolean,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const user_ = await requireRole("owner");
  const parsed = z.string().uuid().safeParse(customerId);
  if (!parsed.success) return { error: "Invalid customer." };

  const [updated] = await db
    .update(customers)
    .set({ archivedAt: archived ? new Date() : null })
    .where(eq(customers.id, parsed.data))
    .returning({ id: customers.id });
  if (!updated) return { error: "Customer not found." };

  await logActivity(
    user_.id,
    "customer",
    parsed.data,
    archived ? "archived" : "restored",
  );
  updateTag(tags.list);
  updateTag(tags.detail(parsed.data));
  return { ok: true };
}
