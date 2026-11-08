/**
 * Pure helpers for inbound channel payloads — no I/O, so the webhook
 * parsing and threading rules are unit-tested.
 */

const DAY_MS = 86_400_000;

/** WhatsApp only allows free-form messages within 24 hours of the contact's last message. */
export function isWithinWhatsAppWindow(
  lastInboundAt: Date | null,
  now = new Date(),
) {
  return (
    lastInboundAt !== null && now.getTime() - lastInboundAt.getTime() < DAY_MS
  );
}

export type WhatsAppMedia = {
  id: string;
  mimeType: string;
  filename?: string;
};

export type InboundWhatsAppMessage = {
  externalId: string;
  /** E.164, e.g. +919876543210. */
  from: string;
  name: string | null;
  sentAt: Date;
  type: string;
  text: string;
  media?: WhatsAppMedia;
};

export type WhatsAppStatusUpdate = {
  externalId: string;
  status: "sent" | "delivered" | "read" | "failed";
  error?: string;
};

type MetaMessage = {
  id: string;
  from: string;
  timestamp?: string;
  type: string;
  text?: { body?: string };
  image?: { id: string; mime_type?: string; caption?: string };
  video?: { id: string; mime_type?: string; caption?: string };
  audio?: { id: string; mime_type?: string };
  sticker?: { id: string; mime_type?: string };
  document?: {
    id: string;
    mime_type?: string;
    caption?: string;
    filename?: string;
  };
  location?: {
    latitude: number;
    longitude: number;
    name?: string;
    address?: string;
  };
  button?: { text?: string };
  interactive?: {
    button_reply?: { title?: string };
    list_reply?: { title?: string };
  };
  reaction?: { emoji?: string };
};

type MetaStatus = {
  id: string;
  status: string;
  errors?: { title?: string; message?: string; code?: number }[];
};

type MetaValue = {
  contacts?: { wa_id: string; profile?: { name?: string } }[];
  messages?: MetaMessage[];
  statuses?: MetaStatus[];
};

/** Text shown for a WhatsApp message, plus the media to fetch if it carries any. */
function describe(message: MetaMessage): {
  text: string;
  media?: WhatsAppMedia;
} {
  switch (message.type) {
    case "text":
      return { text: message.text?.body ?? "" };
    case "image":
    case "video":
    case "audio":
    case "sticker": {
      const part = message[message.type];
      const caption = part && "caption" in part ? (part.caption ?? "") : "";
      return {
        text: caption || `[${message.type}]`,
        media: part
          ? {
              id: part.id,
              mimeType: part.mime_type ?? "application/octet-stream",
            }
          : undefined,
      };
    }
    case "document":
      return {
        text:
          message.document?.caption ||
          `[document] ${message.document?.filename ?? ""}`.trim(),
        media: message.document
          ? {
              id: message.document.id,
              mimeType:
                message.document.mime_type ?? "application/octet-stream",
              filename: message.document.filename,
            }
          : undefined,
      };
    case "location": {
      const loc = message.location;
      if (!loc) return { text: "[location]" };
      const label = [loc.name, loc.address].filter(Boolean).join(", ");
      return {
        text: `📍 ${label ? `${label} — ` : ""}https://maps.google.com/?q=${loc.latitude},${loc.longitude}`,
      };
    }
    case "button":
      return { text: message.button?.text ?? "" };
    case "interactive":
      return {
        text:
          message.interactive?.button_reply?.title ??
          message.interactive?.list_reply?.title ??
          "",
      };
    case "reaction":
      return { text: `Reacted ${message.reaction?.emoji ?? ""}`.trim() };
    default:
      return { text: `[${message.type} message]` };
  }
}

const STATUS_VALUES = new Set(["sent", "delivered", "read", "failed"]);

/** Meta's webhook body → the messages and delivery updates it carries. */
export function parseWhatsAppWebhook(payload: unknown): {
  messages: InboundWhatsAppMessage[];
  statuses: WhatsAppStatusUpdate[];
} {
  const messages: InboundWhatsAppMessage[] = [];
  const statuses: WhatsAppStatusUpdate[] = [];
  const entries =
    (payload as { entry?: { changes?: { value?: MetaValue }[] }[] })?.entry ??
    [];

  for (const entry of entries) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      if (!value) continue;
      const names = new Map(
        (value.contacts ?? []).map((contact) => [
          contact.wa_id,
          contact.profile?.name ?? null,
        ]),
      );
      for (const message of value.messages ?? []) {
        const { text, media } = describe(message);
        messages.push({
          externalId: message.id,
          from: `+${message.from.replace(/^\+/, "")}`,
          name: names.get(message.from) ?? null,
          sentAt: message.timestamp
            ? new Date(Number(message.timestamp) * 1000)
            : new Date(),
          type: message.type,
          text,
          media,
        });
      }
      for (const status of value.statuses ?? []) {
        if (!STATUS_VALUES.has(status.status)) continue;
        const error = status.errors?.[0];
        statuses.push({
          externalId: status.id,
          status: status.status as WhatsAppStatusUpdate["status"],
          error: error
            ? [error.code, error.title ?? error.message]
                .filter(Boolean)
                .join(" ")
            : undefined,
        });
      }
    }
  }
  return { messages, statuses };
}

/** Delivery states only move forward — a late "delivered" never undoes "read". */
const STATUS_RANK = { queued: 0, sent: 1, delivered: 2, read: 3, failed: 4 };
export function isStatusUpgrade(current: string, next: string) {
  const from = STATUS_RANK[current as keyof typeof STATUS_RANK] ?? -1;
  const to = STATUS_RANK[next as keyof typeof STATUS_RANK] ?? -1;
  return next === "failed" ? current !== "read" : to > from;
}

/** STOP / START opt-out keywords (WhatsApp policy). */
export function optKeyword(text: string): "stop" | "start" | null {
  const word = text.trim().toLowerCase();
  if (["stop", "unsubscribe", "stop all"].includes(word)) return "stop";
  if (["start", "subscribe", "unstop"].includes(word)) return "start";
  return null;
}

/** `"Asha Rao" <asha@example.com>` → name + lowercased address. */
export function parseEmailAddress(raw: string): {
  name: string | null;
  email: string;
} {
  const match = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(raw);
  if (match) {
    return {
      name: match[1].trim() || null,
      email: match[2].trim().toLowerCase(),
    };
  }
  return { name: null, email: raw.trim().toLowerCase() };
}

/** The thread token from a reply+<token>@inbound address, if any recipient has one. */
export function extractReplyToken(recipients: string[]) {
  for (const recipient of recipients) {
    const { email } = parseEmailAddress(recipient);
    const match = /^reply\+([a-f0-9]{16,64})@/.exec(email);
    if (match) return match[1];
  }
  return null;
}

/**
 * The new part of an email reply: drops quoted history ("On … wrote:",
 * "> " lines, Outlook's "From:" block) and a trailing signature delimiter.
 */
export function stripQuotedReply(text: string) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const kept: string[] = [];
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const trimmed = line.trim();
    if (/^On .+wrote:$/i.test(trimmed)) break;
    // Gmail wraps long "On … wrote:" headers onto two lines.
    if (
      /^On .+/i.test(trimmed) &&
      /wrote:$/i.test(lines[index + 1]?.trim() ?? "")
    ) {
      break;
    }
    if (/^-{2,}\s*Original Message\s*-{2,}$/i.test(trimmed)) break;
    if (/^From:\s/i.test(trimmed) && kept.some((l) => l.trim() === "")) break;
    if (trimmed === "--" || trimmed === "-- ") break;
    if (trimmed.startsWith(">")) continue;
    kept.push(line);
  }
  return kept
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Plain text from an HTML email body when no text part was sent. */
export function htmlToText(html: string) {
  return html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export type TemplateVariables = Partial<
  Record<
    | "name"
    | "business_name"
    | "booking_link"
    | "quote_link"
    | "pay_link"
    | "review_link",
    string
  >
>;

/** Fills {{name}}-style placeholders; unknown or missing ones are left visible so staff notice. */
export function renderTemplate(body: string, variables: TemplateVariables) {
  return body.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (whole, key: string) => {
    const value = variables[key as keyof TemplateVariables];
    return value ?? whole;
  });
}

/** Placeholders in a template, in order — they become a WhatsApp template's {{1}}, {{2}}… */
export function templateVariableNames(body: string) {
  return [...body.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/g)].map(
    (match) => match[1],
  );
}

/** A one-line preview for the conversation list. */
export function previewText(text: string, max = 140) {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}
