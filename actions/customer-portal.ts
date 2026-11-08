"use server";

import { and, eq, inArray } from "drizzle-orm";
import { updateTag } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/db";
import { appointments, customers } from "@/db/schema";
import type { ActionState, FormState } from "@/lib/action-state";
import { logActivity } from "@/lib/audit";
import { getBusinessSettings } from "@/lib/business";
import { getPortalCustomer } from "@/lib/customer-profile";
import { formatDateTime } from "@/lib/format";
import { ingestInbound } from "@/lib/inbox/ingest";
import { notifyTeam } from "@/lib/notify";
import { toE164 } from "@/lib/phone";

const sendMessageSchema = z.object({
  body: z.string().trim().min(1),
});

export async function sendPortalMessage(body: string): Promise<ActionState> {
  const parsed = sendMessageSchema.safeParse({ body });
  if (!parsed.success) return { error: "Write a message first." };

  const { user, customer } = await getPortalCustomer();
  if (!customer) {
    return { error: "Verify your email before sending messages." };
  }

  // The same inbound path as WhatsApp and email, so it threads, counts as
  // unread and alerts the team.
  await ingestInbound({
    channel: "portal",
    externalKey: customer.id,
    contactName: customer.name,
    customerId: customer.id,
    senderId: user.id,
    body: parsed.data.body,
  });

  updateTag(`customer-${customer.id}`);
  updateTag("inbox");
  return { ok: true };
}

export async function resendVerificationEmail(
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const { user } = await getPortalCustomer();
  if (user.emailVerified) return { error: "Your email is already verified." };

  await auth.api.sendVerificationEmail({
    body: { email: user.email, callbackURL: "/customer-portal" },
  });
  return { ok: true };
}

const portalProfileSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(80),
  phone: z
    .string()
    .trim()
    .regex(/^$|^\+?[0-9 ()-]{7,20}$/, "Use digits, with country code")
    .transform((value) => value || null),
  emailNotifications: z.boolean(),
  whatsappOptIn: z.boolean(),
});

/** The customer's own details and how they want to hear from the business. */
export async function updatePortalProfile(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  const { customer } = await getPortalCustomer();
  if (!customer) return { error: "Verify your email first." };

  const parsed = portalProfileSchema.safeParse({
    name: formData.get("name"),
    phone: String(formData.get("phone") ?? ""),
    emailNotifications: formData.get("emailNotifications") === "on",
    whatsappOptIn: formData.get("whatsappOptIn") === "on",
  });
  if (!parsed.success) {
    return {
      errors: z.flattenError(parsed.error).fieldErrors as Record<
        string,
        string[]
      >,
    };
  }
  const { name, phone, emailNotifications, whatsappOptIn } = parsed.data;
  const phoneE164 = toE164(phone);
  if (phone && !phoneE164) {
    return {
      errors: { phone: ["Enter a valid phone number with country code"] },
    };
  }

  await auth.api.updateUser({ body: { name }, headers: await headers() });
  await db
    .update(customers)
    .set({
      name,
      phone,
      phoneE164,
      emailNotifications,
      // Keep the original consent time while it stays on (WhatsApp audits ask when).
      whatsappOptInAt: whatsappOptIn
        ? (customer.whatsappOptInAt ?? new Date())
        : null,
    })
    .where(eq(customers.id, customer.id));

  updateTag(`customer-${customer.id}`);
  return { ok: true };
}

/** Customers cancel their own upcoming booking, as long as it's outside the notice window. */
export async function cancelMyAppointment(
  appointmentId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const { customer } = await getPortalCustomer();
  if (!customer) return { error: "Verify your email first." };

  const appointment = await db.query.appointments.findFirst({
    where: and(
      eq(appointments.id, appointmentId),
      eq(appointments.customerId, customer.id),
      inArray(appointments.status, ["pending", "scheduled", "confirmed"]),
    ),
  });
  if (!appointment) return { error: "This booking can't be changed." };

  const settings = await getBusinessSettings();
  if (
    appointment.startTime.getTime() <
    Date.now() + settings.minNoticeHours * 3_600_000
  ) {
    return {
      error: `It's too close to the time to cancel online — please call ${settings.phone ?? "us"}.`,
    };
  }

  await db
    .update(appointments)
    .set({ status: "cancelled" })
    .where(eq(appointments.id, appointment.id));
  await logActivity(
    { userId: customer.userId, type: "customer" },
    "appointment",
    appointment.id,
    "cancelled_by_customer",
  );
  await notifyTeam({
    heading: `${customer.name} cancelled ${appointment.serviceType} on ${formatDateTime(appointment.startTime)}`,
    lines: ["Cancelled from the client portal. The slot is free again."],
    path: `/appointments/${appointment.id}`,
    actionLabel: "Open booking",
    assigneeId: appointment.staffId,
  });
  return { ok: true };
}
