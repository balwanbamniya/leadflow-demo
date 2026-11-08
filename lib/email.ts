import "server-only";
import type { ReactElement } from "react";
import { Resend } from "resend";
import { env, features } from "@/lib/env";

export type EmailResult =
  | { ok: true; id?: string }
  | { ok: false; error: string };

/** Resend's shared test sender — only delivers to the Resend account owner. Set EMAIL_FROM to a verified domain in production. */
const FALLBACK_FROM = "LeadFlow <onboarding@resend.dev>";

let client: Resend | null = null;

/** Resend's client, for the inbound-email helpers in lib/channels/email.ts. */
export function getResendClient() {
  return getResend();
}

export function isEmailConfigured() {
  return features.email;
}

/** Built on first use: `new Resend()` throws without an API key, which used to crash every module importing this file. */
function getResend() {
  client ??= new Resend(env.RESEND_API_KEY);
  return client;
}

export type EmailAttachment = { filename: string; content: string };

/**
 * Never throws — callers decide whether a failed send matters. Resend reports
 * delivery errors in the return value rather than by throwing, so both paths
 * are checked.
 */
export async function sendEmail({
  to,
  subject,
  react,
  text,
  attachments,
  replyTo,
  headers,
}: {
  to: string | string[];
  subject: string;
  attachments?: EmailAttachment[];
  /** Overrides EMAIL_REPLY_TO, e.g. a conversation's reply+token address. */
  replyTo?: string;
  headers?: Record<string, string>;
} & (
  | { react: ReactElement; text?: string }
  | { react?: undefined; text: string }
)): Promise<EmailResult> {
  if (!isEmailConfigured()) {
    console.warn(`Email "${subject}" not sent: RESEND_API_KEY is not set`);
    return { ok: false, error: "Email is not configured" };
  }

  try {
    const { data, error } = await getResend().emails.send({
      from: env.EMAIL_FROM || FALLBACK_FROM,
      replyTo: replyTo || env.EMAIL_REPLY_TO || undefined,
      to,
      subject,
      ...(react ? { react, text } : { text: text as string }),
      headers,
      attachments: attachments?.map((file) => ({
        filename: file.filename,
        content: Buffer.from(file.content),
      })),
    });
    if (error) {
      console.error("Failed to send email", error);
      return { ok: false, error: error.message };
    }
    return { ok: true, id: data?.id };
  } catch (error) {
    console.error("Failed to send email", error);
    return { ok: false, error: "Email could not be sent" };
  }
}
