"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { businessHours, businessSettings, timeOff, user } from "@/db/schema";
import type { ActionState, FormState } from "@/lib/action-state";
import { CURRENCY_CODES } from "@/lib/currencies";
import { requireOwner } from "@/lib/dal";
import { LOGO_FOLDER, SLOT_INTERVALS } from "@/lib/settings-options";
import { businessDayRange, startOfBusinessDay } from "@/lib/time";
import { isTrustedUploadUrl } from "@/lib/uploads";

/** Empty form fields arrive as "" — store them as null. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null);

function fieldErrors(error: z.ZodError) {
  return z.flattenError(error).fieldErrors as Record<string, string[]>;
}

/** Writes part of the settings row, creating it (with column defaults) on first save. */
async function saveSettings(
  values: Partial<typeof businessSettings.$inferInsert>,
) {
  await db
    .insert(businessSettings)
    .values({ id: 1, ...values })
    .onConflictDoUpdate({ target: businessSettings.id, set: values });
  revalidatePath("/", "layout");
}

const profileSchema = z.object({
  name: z.string().trim().min(1, "Enter the business name").max(80),
  legalName: optionalText(120),
  logoUrl: optionalText(500).refine(
    (url) => !url || isTrustedUploadUrl(url, LOGO_FOLDER),
    "Upload the logo with the button above",
  ),
  email: z
    .union([z.literal(""), z.email("Enter a valid email")])
    .transform((value) => value || null),
  phone: optionalText(30),
  whatsappNumber: z
    .string()
    .trim()
    .regex(/^$|^\+?[0-9 ()-]{7,20}$/, "Use digits, with country code")
    .transform((value) => value || null),
  website: z
    .union([z.literal(""), z.url("Include https://")])
    .transform((value) => value || null),
  address: optionalText(500),
  taxId: optionalText(30).transform((value) => value?.toUpperCase() ?? null),
});

export async function updateBusinessProfile(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireOwner();
  const parsed = profileSchema.safeParse(
    Object.fromEntries(
      Object.keys(profileSchema.shape).map((key) => [
        key,
        String(formData.get(key) ?? ""),
      ]),
    ),
  );
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  await saveSettings(parsed.data);
  return { ok: true };
}

const documentsSchema = z.object({
  currency: z.enum(CURRENCY_CODES),
  taxLabel: z.string().trim().min(1, "Name the tax, e.g. GST").max(20),
  defaultTaxRate: z.coerce.number().min(0).max(100),
  invoicePrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{1,12}$/, "Letters, digits and dashes only"),
  quotePrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{1,12}$/, "Letters, digits and dashes only"),
  paymentTermsDays: z.coerce.number().int().min(0).max(365),
  quoteValidityDays: z.coerce.number().int().min(1).max(365),
  documentFooter: optionalText(2000),
  autoInvoiceReminders: z.boolean(),
});

export async function updateDocumentSettings(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireOwner();
  const parsed = documentsSchema.safeParse({
    ...Object.fromEntries(
      Object.keys(documentsSchema.shape).map((key) => [
        key,
        String(formData.get(key) ?? ""),
      ]),
    ),
    autoInvoiceReminders: formData.get("autoInvoiceReminders") === "on",
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  await saveSettings({
    ...parsed.data,
    defaultTaxRate: parsed.data.defaultTaxRate.toFixed(2),
  });
  return { ok: true };
}

const bookingSchema = z.object({
  autoConfirmBookings: z.boolean(),
  minNoticeHours: z.coerce.number().int().min(0).max(720),
  maxAdvanceDays: z.coerce.number().int().min(1).max(365),
  slotIntervalMinutes: z.coerce
    .number()
    .refine(
      (value) => (SLOT_INTERVALS as readonly number[]).includes(value),
      "Pick one of the listed intervals",
    ),
  bufferMinutes: z.coerce.number().int().min(0).max(240),
  concurrentBookings: z.coerce.number().int().min(1).max(50),
});

export async function updateBookingRules(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireOwner();
  const parsed = bookingSchema.safeParse({
    autoConfirmBookings: formData.get("autoConfirmBookings") === "on",
    minNoticeHours: formData.get("minNoticeHours"),
    maxAdvanceDays: formData.get("maxAdvanceDays"),
    slotIntervalMinutes: formData.get("slotIntervalMinutes"),
    bufferMinutes: formData.get("bufferMinutes"),
    concurrentBookings: formData.get("concurrentBookings"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  await saveSettings(parsed.data);
  return { ok: true };
}

const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");

const hoursSchema = z
  .array(
    z
      .object({
        weekday: z.number().int().min(0).max(6),
        opensAt: clockTime,
        closesAt: clockTime,
      })
      .refine((range) => range.closesAt > range.opensAt, {
        message: "Closing time must be after opening time",
      }),
  )
  .max(28)
  .superRefine((ranges, ctx) => {
    for (let weekday = 0; weekday < 7; weekday++) {
      const day = ranges
        .filter((range) => range.weekday === weekday)
        .sort((a, b) => a.opensAt.localeCompare(b.opensAt));
      for (let i = 1; i < day.length; i++) {
        if (day[i].opensAt < day[i - 1].closesAt) {
          ctx.addIssue({
            code: "custom",
            message: "Opening hours on the same day can't overlap",
          });
          return;
        }
      }
    }
  });

/** Replaces the whole weekly schedule in one batch. */
export async function updateBusinessHours(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireOwner();

  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("hours") ?? "[]"));
  } catch {
    return { error: "Couldn't read the schedule — reload and try again." };
  }
  const parsed = hoursSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the hours" };
  }

  const clear = db.delete(businessHours);
  if (parsed.data.length === 0) {
    await clear;
  } else {
    await db.batch([clear, db.insert(businessHours).values(parsed.data)]);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

const timeOffSchema = z
  .object({
    staffId: z.string().transform((value) => value || null),
    startDate: z.iso.date("Pick a start date"),
    endDate: z.iso.date("Pick an end date"),
    reason: optionalText(200),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: "The last day can't be before the first",
    path: ["endDate"],
  });

/** Whole days off, inclusive, in the business timezone. */
export async function addTimeOff(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireOwner();
  const parsed = timeOffSchema.safeParse({
    staffId: String(formData.get("staffId") ?? ""),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    reason: String(formData.get("reason") ?? ""),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  if (parsed.data.staffId) {
    const member = await db.query.user.findFirst({
      where: eq(user.id, parsed.data.staffId),
      columns: { role: true },
    });
    if (!member || member.role === "customer") {
      return { errors: { staffId: ["Pick a member of the team"] } };
    }
  }

  const startsAt = startOfBusinessDay(parsed.data.startDate);
  const endsAt = businessDayRange(parsed.data.endDate)?.end;
  if (!startsAt || !endsAt) return { error: "Invalid dates" };

  await db.insert(timeOff).values({
    staffId: parsed.data.staffId,
    startsAt,
    endsAt,
    reason: parsed.data.reason,
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteTimeOff(
  timeOffId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  await requireOwner();
  const parsed = z.uuid().safeParse(timeOffId);
  if (!parsed.success) return { error: "Invalid entry." };

  const [deleted] = await db
    .delete(timeOff)
    .where(eq(timeOff.id, parsed.data))
    .returning({ id: timeOff.id });
  if (deleted) revalidatePath("/", "layout");
  return deleted ? { ok: true } : { error: "Already removed." };
}

/** The WhatsApp first-contact greeting; off stores null. */
export async function updateAutoReply(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireOwner();
  const enabled = formData.get("autoReplyEnabled") === "on";
  const text = String(formData.get("whatsappAutoReply") ?? "").trim();
  if (enabled && !text) {
    return { errors: { whatsappAutoReply: ["Write the greeting first"] } };
  }
  if (text.length > 1000) {
    return { errors: { whatsappAutoReply: ["Keep it under 1000 characters"] } };
  }
  await saveSettings({ whatsappAutoReply: enabled ? text : null });
  return { ok: true };
}

const reviewSchema = z.object({
  googleReviewUrl: z
    .union([z.literal(""), z.url("Paste the full https:// link")])
    .transform((value) => value || null)
    .refine(
      (url) => !url || url.startsWith("https://"),
      "Paste the full https:// link",
    ),
  autoReviewRequests: z.boolean(),
});

/** Google review link, and whether completing a job asks for a review automatically. */
export async function updateReviewSettings(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireOwner();
  const parsed = reviewSchema.safeParse({
    googleReviewUrl: String(formData.get("googleReviewUrl") ?? "").trim(),
    autoReviewRequests: formData.get("autoReviewRequests") === "on",
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  if (parsed.data.autoReviewRequests && !parsed.data.googleReviewUrl) {
    return {
      errors: {
        googleReviewUrl: ["Add the link to turn on automatic requests"],
      },
    };
  }
  await saveSettings(parsed.data);
  return { ok: true };
}
