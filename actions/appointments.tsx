"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { updateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { appointments, customers, leads, services, user } from "@/db/schema";
import { AppointmentConfirmationEmail } from "@/emails/appointment-confirmation";
import { RequestUpdateEmail } from "@/emails/request-update";
import type { ActionState } from "@/lib/action-state";
import { logActivity } from "@/lib/audit";
import { staffConflictWarning } from "@/lib/booking/conflicts";
import { appUrl, getBusinessSettings, toEmailBrand } from "@/lib/business";
import { requireStaff } from "@/lib/dal";
import { sendEmail } from "@/lib/email";
import { formatDateTime } from "@/lib/format";
import { buildIcs } from "@/lib/ics";
import {
  appointmentScope,
  findScopedAppointment,
  findScopedCustomer,
  scoped,
} from "@/lib/permissions";
import { sendReviewRequest } from "@/lib/reviews";
import { parseBusinessDateTime } from "@/lib/time";

const tags = {
  list: "appointments",
  detail: (id: string) => `appointment-${id}`,
};

/** Statuses an appointment can still be changed from. */
const OPEN_STATUSES = ["pending", "scheduled", "confirmed"] as const;

/** `datetime-local` wall-clock time, read in the business timezone (not the server's). */
const businessDateTime = z.string().transform((value, ctx) => {
  const date = parseBusinessDateTime(value);
  if (!date) {
    ctx.addIssue({ code: "custom", message: "Enter a valid date and time" });
    return z.NEVER;
  }
  return date;
});

const timeRangeSchema = z
  .object({ startTime: businessDateTime, endTime: businessDateTime })
  .refine((data) => data.endTime > data.startTime, {
    message: "End time must be after start time",
    path: ["endTime"],
  });

const appointmentSchema = z
  .object({
    customerId: z.string().uuid(),
    staffId: z.string().trim().optional(),
    title: z.string().trim().min(1),
    description: z.string().trim().optional(),
    /** A catalog service, or none with a free-text `serviceType`. */
    serviceId: z.union([z.literal(""), z.uuid()]).optional(),
    serviceType: z.string().trim().max(80).optional(),
  })
  .and(timeRangeSchema);

export type AppointmentFormState = {
  errors?: Record<string, string[]>;
  ok?: boolean;
  /** Saved, with something worth knowing (e.g. an overlapping booking). */
  warning?: string;
};

function fieldErrors(error: z.ZodError) {
  return z.flattenError(error).fieldErrors as Record<string, string[]>;
}

export async function createAppointment(
  _prevState: AppointmentFormState,
  formData: FormData,
): Promise<AppointmentFormState> {
  const user_ = await requireStaff();

  const parsed = appointmentSchema.safeParse({
    customerId: formData.get("customerId"),
    staffId: formData.get("staffId") || undefined,
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    serviceId: formData.get("serviceId") || undefined,
    serviceType: formData.get("serviceType") || undefined,
    startTime: formData.get("startTime"),
    endTime: formData.get("endTime"),
  });
  if (!parsed.success) {
    return { errors: fieldErrors(parsed.error) };
  }

  const [customer, staffMember, service] = await Promise.all([
    findScopedCustomer(user_, parsed.data.customerId),
    parsed.data.staffId
      ? db.query.user.findFirst({
          where: and(
            eq(user.id, parsed.data.staffId),
            inArray(user.role, ["owner", "staff"]),
            isNull(user.deactivatedAt),
          ),
        })
      : undefined,
    parsed.data.serviceId
      ? db.query.services.findFirst({
          where: eq(services.id, parsed.data.serviceId),
        })
      : undefined,
  ]);
  if (!customer) return { errors: { customerId: ["Customer not found"] } };
  if (parsed.data.serviceId && !service) {
    return { errors: { serviceId: ["That service no longer exists"] } };
  }
  const serviceType = service?.name ?? parsed.data.serviceType;
  if (!serviceType) {
    return { errors: { serviceType: ["Pick a service or describe one"] } };
  }
  if (parsed.data.staffId && !staffMember) {
    return { errors: { staffId: ["Pick a member of the team"] } };
  }

  const [appointment] = await db
    .insert(appointments)
    .values({
      customerId: customer.id,
      staffId: staffMember?.id ?? null,
      title: parsed.data.title,
      description: parsed.data.description,
      serviceId: service?.id ?? null,
      serviceType,
      startTime: parsed.data.startTime,
      endTime: parsed.data.endTime,
    })
    .returning();

  await logActivity(user_.id, "appointment", appointment.id, "created");
  updateTag(tags.list);

  const conflict = await staffConflictWarning({
    staffId: appointment.staffId,
    start: appointment.startTime,
    end: appointment.endTime,
    excludeId: appointment.id,
  });

  const settings = await getBusinessSettings();
  await sendEmail({
    to: customer.email,
    subject: `Appointment confirmed: ${appointment.title}`,
    react: (
      <AppointmentConfirmationEmail
        brand={toEmailBrand(settings)}
        customerName={customer.name}
        title={appointment.title}
        serviceType={appointment.serviceType}
        startTime={formatDateTime(appointment.startTime)}
        endTime={formatDateTime(appointment.endTime)}
      />
    ),
  });

  return conflict ? { ok: true, warning: conflict } : { ok: true };
}

const rescheduleSchema = z
  .object({ id: z.string().uuid() })
  .and(timeRangeSchema);

export async function rescheduleAppointment(
  _prevState: AppointmentFormState,
  formData: FormData,
): Promise<AppointmentFormState> {
  const user_ = await requireStaff();

  const parsed = rescheduleSchema.safeParse({
    id: formData.get("id"),
    startTime: formData.get("startTime"),
    endTime: formData.get("endTime"),
  });
  if (!parsed.success) {
    return { errors: fieldErrors(parsed.error) };
  }

  const existing = await findScopedAppointment(user_, parsed.data.id);
  if (!existing) return { errors: { id: ["Appointment not found"] } };

  const unchanged =
    existing.startTime.getTime() === parsed.data.startTime.getTime() &&
    existing.endTime.getTime() === parsed.data.endTime.getTime();
  if (unchanged) return { ok: true };

  const [updated] = await db
    .update(appointments)
    .set({
      startTime: parsed.data.startTime,
      endTime: parsed.data.endTime,
      // New time, new reminder.
      reminderSentAt: null,
    })
    .where(
      and(
        eq(appointments.id, parsed.data.id),
        inArray(appointments.status, OPEN_STATUSES),
      ),
    )
    .returning({ id: appointments.id });
  if (!updated) {
    return {
      errors: { id: ["Completed or cancelled appointments can't be moved"] },
    };
  }

  await logActivity(user_.id, "appointment", parsed.data.id, "rescheduled", {
    from: existing.startTime.toISOString(),
    to: parsed.data.startTime.toISOString(),
  });

  updateTag(tags.list);
  updateTag(tags.detail(parsed.data.id));

  const conflict = await staffConflictWarning({
    staffId: existing.staffId,
    start: parsed.data.startTime,
    end: parsed.data.endTime,
    excludeId: existing.id,
  });
  return conflict ? { ok: true, warning: conflict } : { ok: true };
}

const notesSchema = z.object({
  id: z.string().uuid(),
  notes: z.string().trim().max(5000),
});

export async function saveAppointmentNotes(
  _prevState: AppointmentFormState,
  formData: FormData,
): Promise<AppointmentFormState> {
  const user_ = await requireStaff();

  const parsed = notesSchema.safeParse({
    id: formData.get("id"),
    notes: formData.get("notes") ?? "",
  });
  if (!parsed.success) {
    return { errors: fieldErrors(parsed.error) };
  }

  const [updated] = await db
    .update(appointments)
    .set({ notes: parsed.data.notes || null })
    .where(scoped(eq(appointments.id, parsed.data.id), appointmentScope(user_)))
    .returning({ id: appointments.id });
  if (!updated) return { errors: { id: ["Appointment not found"] } };

  await logActivity(user_.id, "appointment", parsed.data.id, "notes_updated");
  updateTag(tags.detail(parsed.data.id));

  return { ok: true };
}

/** Closes an open appointment; a completed or cancelled one is left alone. */
async function closeAppointment(
  appointmentId: string,
  status: "cancelled" | "completed" | "no_show",
): Promise<ActionState> {
  const user_ = await requireStaff();
  const parsed = z.string().uuid().safeParse(appointmentId);
  if (!parsed.success) return { error: "Invalid appointment." };

  const [updated] = await db
    .update(appointments)
    .set({ status })
    .where(
      scoped(
        eq(appointments.id, parsed.data),
        inArray(appointments.status, OPEN_STATUSES),
        appointmentScope(user_),
      ),
    )
    .returning({ id: appointments.id });
  if (!updated) {
    return { error: "Only scheduled or confirmed appointments can change." };
  }

  await logActivity(user_.id, "appointment", parsed.data, status);
  updateTag(tags.list);
  updateTag(tags.detail(parsed.data));

  if (status === "completed") {
    const settings = await getBusinessSettings();
    if (settings.autoReviewRequests && settings.googleReviewUrl) {
      // Sent after the response; the claim on reviewRequestedAt keeps it to once.
      after(() => sendReviewRequest(parsed.data, null).then(() => undefined));
    }
  }
  return { ok: true };
}

/** The customer didn't turn up — kept apart from cancellations for reporting. */
export async function markNoShow(
  appointmentId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  return closeAppointment(appointmentId, "no_show");
}

/** "Ask for a review" on a completed job. */
export async function requestReview(
  appointmentId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const user_ = await requireStaff();
  const appointment = await findScopedAppointment(user_, appointmentId);
  if (!appointment) return { error: "Appointment not found." };
  const result = await sendReviewRequest(appointment.id, user_.id);
  if (!result.ok) return { error: result.error };
  await logActivity(
    user_.id,
    "appointment",
    appointment.id,
    "review_requested",
    {
      channel: result.channel,
    },
  );
  updateTag(tags.detail(appointment.id));
  return { ok: true };
}

export async function cancelAppointment(
  appointmentId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  return closeAppointment(appointmentId, "cancelled");
}

export async function completeAppointment(
  appointmentId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  return closeAppointment(appointmentId, "completed");
}

async function emailRequestUpdate(
  appointment: typeof appointments.$inferSelect,
  kind: "booking-confirmed" | "booking-declined",
  note?: string | null,
) {
  const [customer, lead, settings] = await Promise.all([
    db.query.customers.findFirst({
      where: eq(customers.id, appointment.customerId),
    }),
    appointment.leadId
      ? db.query.leads.findFirst({ where: eq(leads.id, appointment.leadId) })
      : undefined,
    getBusinessSettings(),
  ]);
  if (!customer) return { ok: false };
  const when = formatDateTime(appointment.startTime);
  return sendEmail({
    to: customer.email,
    subject:
      kind === "booking-confirmed"
        ? `Confirmed: ${appointment.serviceType} on ${when}`
        : `About your booking request — ${settings.name}`,
    react: (
      <RequestUpdateEmail
        brand={toEmailBrand(settings)}
        kind={kind}
        name={customer.name}
        details={[`Service: ${appointment.serviceType}`, `When: ${when}`]}
        note={note}
        trackerUrl={appUrl(
          lead ? `/site/request/${lead.publicToken}` : "/site/book",
        )}
      />
    ),
    attachments:
      kind === "booking-confirmed"
        ? [
            {
              filename: "booking.ics",
              content: buildIcs({
                uid: appointment.id,
                start: appointment.startTime,
                end: appointment.endTime,
                summary: `${appointment.serviceType} — ${settings.name}`,
                location: settings.address,
              }),
            },
          ]
        : undefined,
  });
}

const confirmSchema = z.object({
  id: z.uuid(),
  staffId: z.string().trim(),
  startTime: z.string().trim(),
});

/**
 * Accepts an online booking request: assigns who's doing it, optionally
 * moves it to a better time, and sends the customer a calendar invite.
 */
export async function confirmBookingRequest(
  _prevState: AppointmentFormState,
  formData: FormData,
): Promise<AppointmentFormState & { warning?: string }> {
  const user_ = await requireStaff();
  const parsed = confirmSchema.safeParse({
    id: formData.get("id"),
    staffId: String(formData.get("staffId") ?? ""),
    startTime: String(formData.get("startTime") ?? ""),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const request = await findScopedAppointment(user_, parsed.data.id);
  if (!request || request.status !== "pending") {
    return { errors: { id: ["This request was already handled"] } };
  }

  const staffId = parsed.data.staffId || user_.id;
  const member = await db.query.user.findFirst({
    where: and(
      eq(user.id, staffId),
      inArray(user.role, ["owner", "staff"]),
      isNull(user.deactivatedAt),
    ),
  });
  if (!member) return { errors: { staffId: ["Pick a member of the team"] } };

  let startTime = request.startTime;
  let endTime = request.endTime;
  if (parsed.data.startTime) {
    const moved = parseBusinessDateTime(parsed.data.startTime);
    if (!moved)
      return { errors: { startTime: ["Enter a valid date and time"] } };
    endTime = new Date(
      moved.getTime() +
        (request.endTime.getTime() - request.startTime.getTime()),
    );
    startTime = moved;
  }

  const [confirmed] = await db
    .update(appointments)
    .set({
      status: "confirmed",
      staffId,
      startTime,
      endTime,
      reminderSentAt: null,
    })
    .where(
      and(eq(appointments.id, request.id), eq(appointments.status, "pending")),
    )
    .returning();
  if (!confirmed)
    return { errors: { id: ["This request was already handled"] } };

  if (confirmed.leadId) {
    await db
      .update(leads)
      .set({ status: "won", assignedTo: staffId })
      .where(eq(leads.id, confirmed.leadId));
  }
  await logActivity(user_.id, "appointment", confirmed.id, "confirmed", {
    staffId,
    moved: Boolean(parsed.data.startTime),
  });

  const sent = await emailRequestUpdate(confirmed, "booking-confirmed");
  updateTag(tags.list);
  updateTag(tags.detail(confirmed.id));
  const conflict = await staffConflictWarning({
    staffId,
    start: confirmed.startTime,
    end: confirmed.endTime,
    excludeId: confirmed.id,
  });
  return {
    ok: true,
    warning:
      [
        sent.ok
          ? null
          : "Confirmed, but the email to the customer could not be delivered.",
        conflict,
      ]
        .filter(Boolean)
        .join(" ") || undefined,
  };
}

const declineSchema = z.object({
  id: z.uuid(),
  reason: z.string().trim().max(500),
});

/** Turns down a booking request and frees the slot; the reason goes to the customer. */
export async function declineBookingRequest(
  _prevState: AppointmentFormState,
  formData: FormData,
): Promise<AppointmentFormState & { warning?: string }> {
  const user_ = await requireStaff();
  const parsed = declineSchema.safeParse({
    id: formData.get("id"),
    reason: String(formData.get("reason") ?? ""),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const request = await findScopedAppointment(user_, parsed.data.id);
  if (!request || request.status !== "pending") {
    return { errors: { id: ["This request was already handled"] } };
  }
  const [declined] = await db
    .update(appointments)
    .set({ status: "cancelled" })
    .where(
      and(eq(appointments.id, request.id), eq(appointments.status, "pending")),
    )
    .returning();
  if (!declined)
    return { errors: { id: ["This request was already handled"] } };

  await logActivity(user_.id, "appointment", declined.id, "declined", {
    reason: parsed.data.reason || null,
  });
  const sent = await emailRequestUpdate(
    declined,
    "booking-declined",
    parsed.data.reason || null,
  );
  updateTag(tags.list);
  updateTag(tags.detail(declined.id));
  return {
    ok: true,
    warning: sent.ok
      ? undefined
      : "Declined, but the email to the customer could not be delivered.",
  };
}
