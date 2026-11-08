"use server";

import { and, eq, gt, inArray, lt, sql } from "drizzle-orm";
import { updateTag } from "next/cache";
import { createElement } from "react";
import { z } from "zod";
import { db } from "@/db";
import { appointments, files, leads, quotes, services } from "@/db/schema";
import { RequestUpdateEmail } from "@/emails/request-update";
import type { FormState } from "@/lib/action-state";
import { logActivity } from "@/lib/audit";
import {
  isSlotAvailable,
  SLOT_HOLDING_STATUSES,
} from "@/lib/booking/availability";
import { appUrl, getBusinessSettings, toEmailBrand } from "@/lib/business";
import { findCustomerByContact, findOrCreateCustomer } from "@/lib/contacts";
import { sendEmail } from "@/lib/email";
import { formatDate, formatDateTime } from "@/lib/format";
import { buildIcs } from "@/lib/ics";
import { notifyTeam } from "@/lib/notify";
import { toE164 } from "@/lib/phone";
import { guardPublicSubmission } from "@/lib/public-form";
import { todayKey } from "@/lib/time";
import { isTrustedUpload } from "@/lib/uploads";

const publicActor = { userId: null, type: "public" } as const;

export type PublicFormState = FormState & {
  /** The lead's tracker token once the request is saved. */
  token?: string;
};

function fieldErrors(error: z.ZodError) {
  return z.flattenError(error).fieldErrors as Record<string, string[]>;
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null);

/** Name, email, phone and preferred channel — shared by both public forms. */
const contactSchema = z
  .object({
    name: z.string().trim().min(1, "Tell us your name").max(80),
    email: z.email("Enter a valid email").trim().toLowerCase(),
    phone: optionalText(30),
    preferredContact: z.enum(["email", "whatsapp", "phone"]),
    utmSource: optionalText(100),
    utmMedium: optionalText(100),
    utmCampaign: optionalText(100),
    referrer: optionalText(500),
  })
  .superRefine((data, ctx) => {
    if (data.phone && !toE164(data.phone)) {
      ctx.addIssue({
        code: "custom",
        path: ["phone"],
        message: "That doesn't look like a valid phone number",
      });
    }
    if (data.preferredContact !== "email" && !data.phone) {
      ctx.addIssue({
        code: "custom",
        path: ["phone"],
        message: "Add a number so we can reach you there",
      });
    }
  });

function readContact(formData: FormData) {
  const text = (key: string) => String(formData.get(key) ?? "");
  return {
    name: text("name"),
    email: text("email"),
    phone: text("phone"),
    preferredContact: text("preferredContact") || "email",
    utmSource: text("utm_source"),
    utmMedium: text("utm_medium"),
    utmCampaign: text("utm_campaign"),
    referrer: text("referrer"),
  };
}

const bookingSchema = z.object({
  serviceId: z.uuid("Pick a service"),
  startTime: z.iso.datetime({ message: "Pick a time" }),
  notes: optionalText(1000),
});

/**
 * Online booking: re-checks the slot, then records the enquiry (lead), the
 * customer (found or created) and the appointment — pending until the team
 * confirms, unless the owner turned on auto-confirm.
 */
export async function requestBooking(
  _prevState: PublicFormState,
  formData: FormData,
): Promise<PublicFormState> {
  const blocked = await guardPublicSubmission(formData, "booking");
  if (blocked) return { error: blocked };

  const contact = contactSchema.safeParse(readContact(formData));
  const booking = bookingSchema.safeParse({
    serviceId: formData.get("serviceId"),
    startTime: formData.get("startTime"),
    notes: String(formData.get("notes") ?? ""),
  });
  if (!contact.success || !booking.success) {
    return {
      errors: {
        ...(contact.success ? {} : fieldErrors(contact.error)),
        ...(booking.success ? {} : fieldErrors(booking.error)),
      },
    };
  }

  const service = await db.query.services.findFirst({
    where: and(
      eq(services.id, booking.data.serviceId),
      eq(services.isActive, true),
      eq(services.isBookable, true),
    ),
  });
  if (!service)
    return { errors: { serviceId: ["That service isn't bookable online"] } };

  const start = new Date(booking.data.startTime);
  if (!(await isSlotAvailable(service.durationMinutes, start))) {
    return {
      errors: {
        startTime: ["Someone just took that time — please pick another."],
      },
    };
  }
  const end = new Date(start.getTime() + service.durationMinutes * 60_000);

  const settings = await getBusinessSettings();
  const phoneE164 = toE164(contact.data.phone);
  const customer = await findOrCreateCustomer({
    name: contact.data.name,
    email: contact.data.email,
    phone: contact.data.phone,
    phoneE164,
  });

  const leadId = crypto.randomUUID();
  const status = settings.autoConfirmBookings ? "confirmed" : "pending";
  const [[lead], [appointment]] = await db.batch([
    db
      .insert(leads)
      .values({
        id: leadId,
        name: contact.data.name,
        email: contact.data.email,
        phone: contact.data.phone,
        phoneE164,
        serviceId: service.id,
        serviceRequested: service.name,
        message: booking.data.notes,
        source: "website",
        intent: "booking",
        preferredContact: contact.data.preferredContact,
        customerId: customer.id,
        utmSource: contact.data.utmSource,
        utmMedium: contact.data.utmMedium,
        utmCampaign: contact.data.utmCampaign,
        referrer: contact.data.referrer,
      })
      .returning({ id: leads.id, publicToken: leads.publicToken }),
    db
      .insert(appointments)
      .values({
        customerId: customer.id,
        leadId,
        serviceId: service.id,
        serviceType: service.name,
        title: `${service.name} — ${contact.data.name}`,
        description: booking.data.notes,
        startTime: start,
        endTime: end,
        status,
      })
      .returning({ id: appointments.id }),
  ]);

  // Post-insert concurrency check: if another request claimed the slot in the
  // same instant, roll back this booking and ask the visitor to pick another.
  const bufferMs = settings.bufferMinutes * 60_000;
  const [{ overlapping }] = await db
    .select({ overlapping: sql<number>`count(*)::int` })
    .from(appointments)
    .where(
      and(
        inArray(appointments.status, SLOT_HOLDING_STATUSES),
        lt(appointments.startTime, new Date(end.getTime() + bufferMs)),
        gt(appointments.endTime, new Date(start.getTime() - bufferMs)),
      ),
    );
  if (overlapping > settings.concurrentBookings) {
    await db.batch([
      db.delete(appointments).where(eq(appointments.id, appointment.id)),
      db.delete(leads).where(eq(leads.id, lead.id)),
    ]);
    return {
      errors: {
        startTime: ["Someone just took that time — please pick another."],
      },
    };
  }

  updateTag("leads");
  updateTag("appointments");

  await logActivity(publicActor, "lead", lead.id, "created", {
    intent: "booking",
  });
  await logActivity(publicActor, "appointment", appointment.id, "requested", {
    autoConfirmed: status === "confirmed",
  });

  const trackerUrl = appUrl(`/site/request/${lead.publicToken}`);
  const when = formatDateTime(start);
  await sendEmail({
    to: contact.data.email,
    subject:
      status === "confirmed"
        ? `Booked: ${service.name} on ${when}`
        : `We've received your booking request — ${settings.name}`,
    react: createElement(RequestUpdateEmail, {
      brand: toEmailBrand(settings),
      kind: status === "confirmed" ? "booking-confirmed" : "booking-received",
      name: contact.data.name,
      details: [`Service: ${service.name}`, `When: ${when}`],
      trackerUrl,
    }),
    attachments:
      status === "confirmed"
        ? [
            {
              filename: "booking.ics",
              content: buildIcs({
                uid: appointment.id,
                start,
                end,
                summary: `${service.name} — ${settings.name}`,
                location: settings.address,
              }),
            },
          ]
        : undefined,
  });
  await notifyTeam({
    heading:
      status === "confirmed"
        ? `New booking: ${service.name}, ${when}`
        : `Booking request: ${service.name}, ${when}`,
    lines: [
      `${contact.data.name} · ${contact.data.email}${contact.data.phone ? ` · ${contact.data.phone}` : ""}`,
      `Prefers ${contact.data.preferredContact}`,
      booking.data.notes ? `“${booking.data.notes}”` : "",
    ].filter(Boolean),
    path:
      status === "confirmed"
        ? `/appointments/${appointment.id}`
        : "/appointments?view=requests",
    actionLabel: status === "confirmed" ? "Open booking" : "Review request",
  });

  return { ok: true, token: lead.publicToken };
}

const attachmentSchema = z.object({
  url: z.url(),
  publicId: z.string().min(1),
  name: z.string().trim().min(1).max(200),
  mimeType: z.string().trim().min(1).max(100),
  sizeBytes: z
    .number()
    .int()
    .nonnegative()
    .max(15 * 1024 * 1024),
});

const quoteRequestSchema = z.object({
  serviceId: z.union([z.literal(""), z.uuid()]),
  details: z
    .string()
    .trim()
    .min(10, "A sentence or two about the job helps us quote accurately")
    .max(3000),
  address: optionalText(300),
  preferredDate: z.union([z.literal(""), z.iso.date()]),
  budget: optionalText(60),
  intakeFolder: z
    .string()
    .regex(/^leadflow\/public-intake\/[0-9a-f-]{36}$/)
    .or(z.literal("")),
  attachments: z.array(attachmentSchema).max(5),
});

/** "Request a quote": an enquiry with photos, linked to the customer if we already know them. */
export async function requestQuote(
  _prevState: PublicFormState,
  formData: FormData,
): Promise<PublicFormState> {
  const blocked = await guardPublicSubmission(formData, "quote-request");
  if (blocked) return { error: blocked };

  let attachments: unknown = [];
  try {
    attachments = JSON.parse(String(formData.get("attachments") || "[]"));
  } catch {
    return { error: "Couldn't read your attachments — please try again." };
  }

  const contact = contactSchema.safeParse(readContact(formData));
  const request = quoteRequestSchema.safeParse({
    serviceId: String(formData.get("serviceId") ?? ""),
    details: String(formData.get("details") ?? ""),
    address: String(formData.get("address") ?? ""),
    preferredDate: String(formData.get("preferredDate") ?? ""),
    budget: String(formData.get("budget") ?? ""),
    intakeFolder: String(formData.get("intakeFolder") ?? ""),
    attachments,
  });
  if (!contact.success || !request.success) {
    return {
      errors: {
        ...(contact.success ? {} : fieldErrors(contact.error)),
        ...(request.success ? {} : fieldErrors(request.error)),
      },
    };
  }
  const data = request.data;
  if (
    data.attachments.some(
      (file) =>
        !data.intakeFolder ||
        !isTrustedUpload(file.url, file.publicId, data.intakeFolder),
    )
  ) {
    return { error: "One of the attachments didn't upload properly." };
  }

  const service = data.serviceId
    ? await db.query.services.findFirst({
        where: and(
          eq(services.id, data.serviceId),
          eq(services.isActive, true),
        ),
      })
    : undefined;

  const phoneE164 = toE164(contact.data.phone);
  const existingCustomer = await findCustomerByContact({
    email: contact.data.email,
    phoneE164,
  });
  const message = [
    data.details,
    data.address ? `Address: ${data.address}` : null,
    data.preferredDate
      ? `Preferred date: ${formatDate(data.preferredDate)}`
      : null,
    data.budget ? `Budget: ${data.budget}` : null,
  ]
    .filter(Boolean)
    .join("\n\n");

  const leadId = crypto.randomUUID();
  const [[lead]] = await db.batch([
    db
      .insert(leads)
      .values({
        id: leadId,
        name: contact.data.name,
        email: contact.data.email,
        phone: contact.data.phone,
        phoneE164,
        serviceId: service?.id ?? null,
        serviceRequested: service?.name ?? "Quote request",
        message,
        source: "website",
        intent: "quote",
        preferredContact: contact.data.preferredContact,
        customerId: existingCustomer?.id ?? null,
        utmSource: contact.data.utmSource,
        utmMedium: contact.data.utmMedium,
        utmCampaign: contact.data.utmCampaign,
        referrer: contact.data.referrer,
      })
      .returning({ id: leads.id, publicToken: leads.publicToken }),
    ...data.attachments.map((file) =>
      db.insert(files).values({
        leadId,
        customerId: existingCustomer?.id ?? null,
        name: file.name,
        url: file.url,
        cloudinaryId: file.publicId,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
      }),
    ),
  ]);

  await logActivity(publicActor, "lead", lead.id, "created", {
    intent: "quote",
    attachments: data.attachments.length,
  });

  const settings = await getBusinessSettings();
  const trackerUrl = appUrl(`/site/request/${lead.publicToken}`);
  await sendEmail({
    to: contact.data.email,
    subject: `We've received your request — ${settings.name}`,
    react: createElement(RequestUpdateEmail, {
      brand: toEmailBrand(settings),
      kind: "enquiry-received",
      name: contact.data.name,
      details: service ? [`Service: ${service.name}`] : [],
      trackerUrl,
    }),
  });
  await notifyTeam({
    heading: `Quote request: ${service?.name ?? "new enquiry"} from ${contact.data.name}`,
    lines: [
      `${contact.data.email}${contact.data.phone ? ` · ${contact.data.phone}` : ""} · prefers ${contact.data.preferredContact}`,
      data.details.slice(0, 280),
      data.attachments.length
        ? `${data.attachments.length} photo(s) attached`
        : "",
    ].filter(Boolean),
    path: `/leads/${lead.id}`,
    actionLabel: "Open enquiry",
  });

  return { ok: true, token: lead.publicToken };
}

const responseSchema = z.discriminatedUnion("decision", [
  z.object({
    decision: z.literal("accept"),
    name: z.string().trim().min(1, "Type your name to accept").max(80),
  }),
  z.object({
    decision: z.literal("decline"),
    reason: optionalText(500),
  }),
]);

/** Accept or decline from the emailed quote link; moves the enquiry to won or lost. */
export async function respondToQuote(
  token: string,
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  const blocked = await guardPublicSubmission(formData, "quote-response", {
    limit: 10,
  });
  if (blocked) return { error: blocked };

  const parsed = responseSchema.safeParse({
    decision: formData.get("decision"),
    name: String(formData.get("name") ?? ""),
    reason: String(formData.get("reason") ?? ""),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const quote = await db.query.quotes.findFirst({
    where: eq(quotes.publicToken, token),
    with: { customer: true },
  });
  if (!quote || quote.status !== "sent") {
    return { error: "This quote can no longer be changed." };
  }
  const accepted = parsed.data.decision === "accept";
  if (accepted && quote.validUntil && quote.validUntil < todayKey()) {
    return {
      error: "This quote has expired — reply to us and we'll send a fresh one.",
    };
  }

  const [updated] = await db
    .update(quotes)
    .set({
      status: accepted ? "accepted" : "rejected",
      respondedAt: new Date(),
      respondedByName:
        parsed.data.decision === "accept" ? parsed.data.name : null,
      declineReason:
        parsed.data.decision === "decline" ? parsed.data.reason : null,
    })
    .where(and(eq(quotes.id, quote.id), eq(quotes.status, "sent")))
    .returning({ id: quotes.id });
  if (!updated) return { error: "This quote can no longer be changed." };

  if (quote.leadId) {
    await db
      .update(leads)
      .set({ status: accepted ? "won" : "lost" })
      .where(eq(leads.id, quote.leadId));
  }
  await logActivity(
    { userId: quote.customer?.userId ?? null, type: "customer" },
    "quote",
    quote.id,
    accepted ? "accepted_by_customer" : "declined_by_customer",
    parsed.data.decision === "decline" && parsed.data.reason
      ? { reason: parsed.data.reason }
      : undefined,
  );
  await notifyTeam({
    heading: `${quote.customer?.name ?? "Customer"} ${accepted ? "accepted" : "declined"} quote ${quote.quoteNumber}`,
    lines: [
      parsed.data.decision === "accept"
        ? `Accepted by ${parsed.data.name}. Convert it to an invoice when you're ready.`
        : `Reason: ${parsed.data.reason ?? "not given"}`,
    ],
    path: `/quotes/${quote.id}`,
    actionLabel: "Open quote",
  });
  return { ok: true };
}

/** A customer cancels their own booking from the tracker, within the notice window. */
export async function cancelBookingFromTracker(
  leadToken: string,
  appointmentId: string,
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  const blocked = await guardPublicSubmission(formData, "cancel-booking", {
    limit: 10,
  });
  if (blocked) return { error: blocked };

  const lead = await db.query.leads.findFirst({
    where: eq(leads.publicToken, leadToken),
  });
  const appointment =
    lead &&
    (await db.query.appointments.findFirst({
      where: and(
        eq(appointments.id, appointmentId),
        eq(appointments.leadId, lead.id),
        inArray(appointments.status, ["pending", "scheduled", "confirmed"]),
      ),
    }));
  if (!lead || !appointment) return { error: "This booking can't be changed." };

  const settings = await getBusinessSettings();
  const cutoff = Date.now() + settings.minNoticeHours * 3_600_000;
  if (appointment.startTime.getTime() < cutoff) {
    return {
      error: `It's too close to the time to cancel online — please call ${settings.phone ?? "us"}.`,
    };
  }

  await db
    .update(appointments)
    .set({ status: "cancelled" })
    .where(eq(appointments.id, appointment.id));
  updateTag("appointments");
  await logActivity(
    { userId: null, type: "customer" },
    "appointment",
    appointment.id,
    "cancelled_by_customer",
  );
  if (lead.email) {
    await sendEmail({
      to: lead.email,
      subject: `Booking cancelled — ${settings.name}`,
      react: createElement(RequestUpdateEmail, {
        brand: toEmailBrand(settings),
        kind: "booking-cancelled",
        name: lead.name,
        details: [
          `Service: ${appointment.serviceType}`,
          `Was: ${formatDateTime(appointment.startTime)}`,
        ],
        trackerUrl: appUrl(`/site/request/${lead.publicToken}`),
      }),
    });
  }
  await notifyTeam({
    heading: `${lead.name} cancelled ${appointment.serviceType} on ${formatDateTime(appointment.startTime)}`,
    lines: ["The slot is free again."],
    path: `/appointments/${appointment.id}`,
    actionLabel: "Open booking",
    assigneeId: appointment.staffId,
  });
  return { ok: true };
}
