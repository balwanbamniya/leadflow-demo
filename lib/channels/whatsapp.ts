import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { MessageAttachment } from "@/db/schema";
import { cloudinary } from "@/lib/cloudinary";
import { env, features } from "@/lib/env";
import type { WhatsAppMedia } from "./parse";

export type SendResult =
  | { ok: true; externalId: string | null }
  | { ok: false; error: string };

/** Graph API version; bump when Meta retires the current one. */
const graphBase = () =>
  `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}`;

/** Folder inbound WhatsApp media is copied into (Meta's media URLs expire). */
export const WHATSAPP_MEDIA_FOLDER = "leadflow/inbox";

export function isWhatsAppConfigured() {
  return features.whatsapp;
}

/**
 * Meta signs each webhook with X-Hub-Signature-256: an HMAC of the raw body
 * keyed with the app secret. Without a secret configured, nothing verifies.
 */
export function verifyMetaSignature(rawBody: string, header: string | null) {
  const secret = env.WHATSAPP_APP_SECRET;
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const given = header.slice("sha256=".length);
  return (
    given.length === expected.length &&
    timingSafeEqual(Buffer.from(given), Buffer.from(expected))
  );
}

async function graphPost(body: Record<string, unknown>): Promise<SendResult> {
  try {
    const response = await fetch(
      `${graphBase()}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ messaging_product: "whatsapp", ...body }),
      },
    );
    const json = (await response.json().catch(() => ({}))) as {
      messages?: { id: string }[];
      error?: { message?: string; code?: number };
    };
    if (!response.ok) {
      return {
        ok: false,
        error: json.error?.message ?? `WhatsApp API error ${response.status}`,
      };
    }
    return { ok: true, externalId: json.messages?.[0]?.id ?? null };
  } catch (error) {
    console.error("WhatsApp send failed", error);
    return { ok: false, error: "WhatsApp could not be reached" };
  }
}

const notConfiguredResult = (): SendResult => ({
  ok: false,
  error:
    "WhatsApp Business API is not configured. Add WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN in your environment.",
});

/** Free-form text; only allowed inside the 24-hour customer-service window. */
export async function sendWhatsAppText(to: string, body: string) {
  if (!isWhatsAppConfigured()) return notConfiguredResult();
  return graphPost({
    recipient_type: "individual",
    to: to.replace(/^\+/, ""),
    type: "text",
    text: { body, preview_url: true },
  });
}

/** An approved template, the only way to message someone outside the window. */
export async function sendWhatsAppTemplate(
  to: string,
  template: { name: string; language: string; parameters: string[] },
) {
  if (!isWhatsAppConfigured()) return notConfiguredResult();
  return graphPost({
    to: to.replace(/^\+/, ""),
    type: "template",
    template: {
      name: template.name,
      language: { code: template.language },
      components: template.parameters.length
        ? [
            {
              type: "body",
              parameters: template.parameters.map((text) => ({
                type: "text",
                text,
              })),
            },
          ]
        : [],
    },
  });
}

/**
 * Inbound media arrives as an id; the download URL needs the access token and
 * expires, so the file is copied to Cloudinary and that URL is stored.
 */
export async function fetchWhatsAppMedia(
  media: WhatsAppMedia,
): Promise<MessageAttachment | null> {
  if (!isWhatsAppConfigured() || !features.uploads) {
    return null;
  }
  const auth = {
    Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
  };
  try {
    const meta = (await (
      await fetch(`${graphBase()}/${media.id}`, { headers: auth })
    ).json()) as { url?: string; file_size?: number };
    if (!meta.url) return null;
    const file = await fetch(meta.url, { headers: auth });
    if (!file.ok) return null;
    const bytes = Buffer.from(await file.arrayBuffer());
    // 16 MB is WhatsApp's own ceiling for documents; anything bigger is skipped.
    if (bytes.length > 16 * 1024 * 1024) return null;

    const uploaded = await new Promise<{ secure_url: string }>(
      (resolve, reject) => {
        cloudinary.uploader
          .upload_stream(
            { folder: WHATSAPP_MEDIA_FOLDER, resource_type: "auto" },
            (error, result) =>
              error || !result ? reject(error) : resolve(result),
          )
          .end(bytes);
      },
    );
    return {
      url: uploaded.secure_url,
      name: media.filename ?? media.mimeType.split("/")[0] ?? "attachment",
      contentType: media.mimeType,
      size: bytes.length,
    };
  } catch (error) {
    console.error("WhatsApp media fetch failed", error);
    return null;
  }
}
