import "server-only";
import type { MessageAttachment } from "@/db/schema";
import { cloudinary } from "@/lib/cloudinary";
import { getResendClient, isEmailConfigured, sendEmail } from "@/lib/email";
import { env, features } from "@/lib/env";
import { htmlToText, stripQuotedReply } from "./parse";
import { type SendResult, WHATSAPP_MEDIA_FOLDER } from "./whatsapp";

/** Domain whose MX points at Resend Inbound, e.g. inbox.acme.in or acme.resend.app. */
export const inboundDomain = env.INBOUND_EMAIL_DOMAIN ?? null;

export function isInboundEmailConfigured() {
  return features.inboundEmail;
}

/** Replies to this address land back in the same conversation. */
export function replyAddress(token: string) {
  const domain = env.INBOUND_EMAIL_DOMAIN;
  return domain ? `reply+${token}@${domain}` : undefined;
}

/** The address customers can write or forward enquiries to. */
export function inboxAddress() {
  const domain = env.INBOUND_EMAIL_DOMAIN;
  return domain ? `hello@${domain}` : null;
}

export type ResendInboundEvent = {
  type: string;
  created_at: string;
  data: {
    email_id: string;
    from: string;
    to: string[];
    cc?: string[];
    subject: string;
    message_id: string;
  };
};

/** Resend signs webhooks the Svix way (svix-id / svix-timestamp / svix-signature). */
export function verifyResendWebhook(
  rawBody: string,
  headers: Headers,
): ResendInboundEvent | null {
  const secret = env.RESEND_WEBHOOK_SECRET;
  const id = headers.get("svix-id");
  const timestamp = headers.get("svix-timestamp");
  const signature = headers.get("svix-signature");
  if (!secret || !id || !timestamp || !signature || !isEmailConfigured()) {
    return null;
  }
  try {
    return getResendClient().webhooks.verify({
      payload: rawBody,
      headers: { id, timestamp, signature },
      webhookSecret: secret,
    }) as unknown as ResendInboundEvent;
  } catch {
    return null;
  }
}

/** The webhook carries metadata only; the body comes from the Receiving API. */
export async function fetchReceivedEmail(emailId: string) {
  const { data, error } = await getResendClient().emails.receiving.get(emailId);
  if (error || !data) {
    throw new Error(error?.message ?? "Received email not found");
  }
  const raw = data.text ?? (data.html ? htmlToText(data.html) : "");
  return {
    body: stripQuotedReply(raw) || raw.trim(),
    headers: data.headers ?? {},
    messageId: data.message_id,
    attachmentCount: data.attachments.length,
  };
}

/** Copies up to five attachments (10 MB each) to Cloudinary; Resend's links expire. */
export async function fetchReceivedAttachments(
  emailId: string,
): Promise<MessageAttachment[]> {
  if (!features.uploads) return [];
  const { data } = await getResendClient().emails.receiving.attachments.list({
    emailId,
  });
  const files = (data?.data ?? [])
    .filter((file) => file.size <= 10 * 1024 * 1024)
    .slice(0, 5);
  const stored: MessageAttachment[] = [];
  for (const file of files) {
    try {
      const uploaded = await cloudinary.uploader.upload(file.download_url, {
        folder: WHATSAPP_MEDIA_FOLDER,
        resource_type: "auto",
      });
      stored.push({
        url: uploaded.secure_url,
        name: file.filename ?? "attachment",
        contentType: file.content_type,
        size: file.size,
      });
    } catch (error) {
      console.error("Email attachment copy failed", error);
    }
  }
  return stored;
}

/** A plain-text reply that threads in the customer's mail client and routes their answer back here. */
export async function sendConversationEmail({
  to,
  subject,
  body,
  replyToken,
  inReplyTo,
}: {
  to: string;
  subject: string;
  body: string;
  replyToken: string;
  inReplyTo?: string | null;
}): Promise<SendResult> {
  const result = await sendEmail({
    to,
    subject,
    text: body,
    replyTo: replyAddress(replyToken),
    headers: inReplyTo
      ? { "In-Reply-To": inReplyTo, References: inReplyTo }
      : undefined,
  });
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, externalId: result.id ? `resend:${result.id}` : null };
}
