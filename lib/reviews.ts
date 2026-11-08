import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { createElement } from "react";
import { db } from "@/db";
import { appointments, messageTemplates } from "@/db/schema";
import { ReviewRequestEmail } from "@/emails/review-request";
import { getBusinessSettings, toEmailBrand } from "@/lib/business";
import { isWithinWhatsAppWindow } from "@/lib/channels/parse";
import { isWhatsAppConfigured } from "@/lib/channels/whatsapp";
import { sendEmail } from "@/lib/email";
import { deliverMessage, getOrCreateConversation } from "@/lib/inbox/outbound";
import { variablesFor } from "@/lib/inbox/variables";
import { toE164 } from "@/lib/phone";

export type ReviewResult =
  | { ok: true; channel: "whatsapp" | "email" }
  | { ok: false; error: string };

/**
 * Asks a customer for a Google review after a completed job — on WhatsApp when
 * it can actually go out (open window or an approved template), otherwise by
 * email. Claimed via reviewRequestedAt, so each job asks once.
 */
export async function sendReviewRequest(
  appointmentId: string,
  senderId: string | null,
): Promise<ReviewResult> {
  const settings = await getBusinessSettings();
  if (!settings.googleReviewUrl) {
    return {
      ok: false,
      error: "Add your Google review link under Settings → Inbox first.",
    };
  }

  const [claimed] = await db
    .update(appointments)
    .set({ reviewRequestedAt: new Date() })
    .where(
      and(
        eq(appointments.id, appointmentId),
        eq(appointments.status, "completed"),
        isNull(appointments.reviewRequestedAt),
      ),
    )
    .returning();
  if (!claimed) {
    return { ok: false, error: "A review was already requested for this job." };
  }
  const release = () =>
    db
      .update(appointments)
      .set({ reviewRequestedAt: null })
      .where(eq(appointments.id, appointmentId));

  const customer = await db.query.customers.findFirst({
    where: (table, { eq: equals }) => equals(table.id, claimed.customerId),
  });
  if (!customer) {
    await release();
    return { ok: false, error: "Customer not found." };
  }

  const phone = customer.phoneE164 ?? toE164(customer.phone);
  const template =
    (await db.query.messageTemplates.findFirst({
      where: and(
        eq(messageTemplates.key, "review_request"),
        eq(messageTemplates.isActive, true),
      ),
    })) ?? null;

  if (phone && template && isWhatsAppConfigured()) {
    const conversation = await getOrCreateConversation({
      channel: "whatsapp",
      externalKey: phone,
      contactName: customer.name,
      customerId: customer.id,
    });
    const canSend =
      isWithinWhatsAppWindow(conversation.lastInboundAt) ||
      Boolean(template.whatsappTemplateName);
    if (canSend && !conversation.optedOutAt) {
      const variables = {
        ...(await variablesFor(conversation)),
        review_link: settings.googleReviewUrl,
      };
      const result = await deliverMessage(conversation, {
        body: template.body,
        template,
        variables,
        senderId,
      });
      if (result.ok) return { ok: true, channel: "whatsapp" };
    }
  }

  const sent = await sendEmail({
    to: customer.email,
    subject: `How did we do? — ${settings.name}`,
    react: createElement(ReviewRequestEmail, {
      brand: toEmailBrand(settings),
      customerName: customer.name.split(" ")[0] ?? customer.name,
      serviceType: claimed.serviceType,
      reviewUrl: settings.googleReviewUrl,
    }),
  });
  if (!sent.ok) {
    await release();
    return { ok: false, error: "The review request email could not be sent." };
  }
  return { ok: true, channel: "email" };
}
