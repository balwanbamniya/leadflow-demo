"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { services } from "@/db/schema";
import type { ActionState, FormState } from "@/lib/action-state";
import { requireOwner } from "@/lib/dal";
import { isUniqueViolation } from "@/lib/db-errors";
import { slugify } from "@/lib/slug";

const serviceSchema = z.object({
  id: z.union([z.literal(""), z.uuid()]),
  name: z.string().trim().min(1, "Name the service").max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^$|^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Lowercase letters, digits, dashes",
    ),
  description: z
    .string()
    .trim()
    .max(1000)
    .transform((value) => value || null),
  durationMinutes: z.coerce
    .number()
    .int()
    .min(5)
    .max(24 * 60),
  priceFrom: z
    .string()
    .trim()
    .transform((value, ctx) => {
      if (!value) return null;
      const amount = Number(value);
      if (!Number.isFinite(amount) || amount < 0) {
        ctx.addIssue({ code: "custom", message: "Enter a price of 0 or more" });
        return z.NEVER;
      }
      return amount.toFixed(2);
    }),
  sortOrder: z.coerce.number().int().min(0).max(999),
  isBookable: z.boolean(),
  isPublic: z.boolean(),
});

/** Creates a service, or updates one when the form carries its id. */
export async function saveService(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireOwner();

  const parsed = serviceSchema.safeParse({
    id: String(formData.get("id") ?? ""),
    name: String(formData.get("name") ?? ""),
    slug: String(formData.get("slug") ?? ""),
    description: String(formData.get("description") ?? ""),
    durationMinutes: formData.get("durationMinutes"),
    priceFrom: String(formData.get("priceFrom") ?? ""),
    sortOrder: formData.get("sortOrder") || 0,
    isBookable: formData.get("isBookable") === "on",
    isPublic: formData.get("isPublic") === "on",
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
  const slug = values.slug || slugify(values.name);
  if (!slug)
    return { errors: { slug: ["Add a slug using letters or digits"] } };

  const taken = await db.query.services.findFirst({
    where: id
      ? and(eq(services.slug, slug), ne(services.id, id))
      : eq(services.slug, slug),
    columns: { id: true },
  });
  if (taken) return { errors: { slug: ["Another service already uses this"] } };

  try {
    if (id) {
      const [updated] = await db
        .update(services)
        .set({ ...values, slug })
        .where(eq(services.id, id))
        .returning({ id: services.id });
      if (!updated) return { error: "That service no longer exists." };
    } else {
      await db.insert(services).values({ ...values, slug });
    }
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { errors: { slug: ["Another service already uses this"] } };
    }
    throw error;
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Archiving hides a service from pickers and the public site but keeps past bookings linked. */
export async function setServiceActive(
  serviceId: string,
  isActive: boolean,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  await requireOwner();
  const parsed = z.uuid().safeParse(serviceId);
  if (!parsed.success) return { error: "Invalid service." };

  const [updated] = await db
    .update(services)
    .set({ isActive })
    .where(eq(services.id, parsed.data))
    .returning({ id: services.id });
  if (updated) revalidatePath("/", "layout");
  return updated ? { ok: true } : { error: "That service no longer exists." };
}

/** Permanent; appointments keep their booked service name and lose only the link. */
export async function deleteService(
  serviceId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  await requireOwner();
  const parsed = z.uuid().safeParse(serviceId);
  if (!parsed.success) return { error: "Invalid service." };

  const [deleted] = await db
    .delete(services)
    .where(eq(services.id, parsed.data))
    .returning({ id: services.id });
  if (deleted) revalidatePath("/", "layout");
  return deleted ? { ok: true } : { error: "Already deleted." };
}
