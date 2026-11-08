import "server-only";
import { z } from "zod";

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === ""
    ? undefined
    : typeof value === "string"
      ? value.trim()
      : value;

const optionalString = z.preprocess(emptyToUndefined, z.string().optional());

const optionalMinString = (min: number) =>
  z.preprocess(emptyToUndefined, z.string().min(min).optional());

const defaultedString = (fallback: string) =>
  z.preprocess(emptyToUndefined, z.string().default(fallback));

const baseSchema = z.object({
  DATABASE_URL: z.preprocess(emptyToUndefined, z.url()),
  BETTER_AUTH_SECRET: z.preprocess(emptyToUndefined, z.string().min(32)),
  BETTER_AUTH_URL: defaultedString("http://localhost:3000"),

  OWNER_NAME: optionalString,
  OWNER_EMAIL: z.preprocess(emptyToUndefined, z.email().optional()),
  OWNER_PASSWORD: optionalMinString(8),

  RESEND_API_KEY: optionalString,
  EMAIL_FROM: optionalString,
  EMAIL_REPLY_TO: optionalString,
  INBOUND_EMAIL_DOMAIN: optionalString,
  RESEND_WEBHOOK_SECRET: optionalString,

  NEXT_PUBLIC_BUSINESS_TIMEZONE: defaultedString("Asia/Kolkata"),
  NEXT_PUBLIC_DEFAULT_COUNTRY: defaultedString("IN"),
  EMBED_ALLOWED_ORIGINS: optionalString,

  NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME: optionalString,
  NEXT_PUBLIC_CLOUDINARY_API_KEY: optionalString,
  CLOUDINARY_API_SECRET: optionalString,

  RAZORPAY_KEY_ID: optionalString,
  RAZORPAY_KEY_SECRET: optionalString,
  RAZORPAY_WEBHOOK_SECRET: optionalString,

  OPENAI_API_KEY: optionalString,
  OPENAI_MODEL: defaultedString("gpt-4o-mini"),

  CRON_SECRET: optionalMinString(16),

  NEXT_PUBLIC_TURNSTILE_SITE_KEY: optionalString,
  TURNSTILE_SECRET_KEY: optionalString,

  WHATSAPP_PHONE_NUMBER_ID: optionalString,
  WHATSAPP_ACCESS_TOKEN: optionalString,
  WHATSAPP_APP_SECRET: optionalString,
  WHATSAPP_VERIFY_TOKEN: optionalString,
  WHATSAPP_API_VERSION: defaultedString("v23.0"),
});

type BaseEnv = z.infer<typeof baseSchema>;

const REQUIRED_PAIRS: readonly (readonly [keyof BaseEnv, keyof BaseEnv])[] = [
  ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"],
  ["CLOUDINARY_API_SECRET", "NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME"],
  ["CLOUDINARY_API_SECRET", "NEXT_PUBLIC_CLOUDINARY_API_KEY"],
  ["TURNSTILE_SECRET_KEY", "NEXT_PUBLIC_TURNSTILE_SITE_KEY"],
  ["WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ACCESS_TOKEN"],
  ["INBOUND_EMAIL_DOMAIN", "RESEND_WEBHOOK_SECRET"],
];

export const envSchema = baseSchema.superRefine((data, ctx) => {
  for (const [first, second] of REQUIRED_PAIRS) {
    const hasFirst = Boolean(data[first]);
    const hasSecond = Boolean(data[second]);
    if (hasFirst !== hasSecond) {
      const missingKey = hasFirst ? second : first;
      const presentKey = hasFirst ? first : second;
      ctx.addIssue({
        code: "custom",
        path: [missingKey],
        message: `${missingKey} is required when ${presentKey} is set`,
      });
    }
  }
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(raw: NodeJS.ProcessEnv = process.env): Env {
  if (raw.SKIP_ENV_VALIDATION === "1" || raw.SKIP_ENV_VALIDATION === "true") {
    return baseSchema
      .extend({
        DATABASE_URL: defaultedString("postgres://localhost:5432/leadflow"),
        BETTER_AUTH_SECRET: defaultedString(
          "skip-env-validation-placeholder-secret-32c",
        ),
      })
      .parse(raw);
  }
  return envSchema.parse(raw);
}

const cachedEnv = parseEnv(process.env);

function currentEnv(): Env {
  return process.env.NODE_ENV === "test" ? parseEnv(process.env) : cachedEnv;
}

export const env: Env = new Proxy(cachedEnv, {
  get(_target, prop: keyof Env) {
    return currentEnv()[prop];
  },
});

export function getFeatures(e: Env = currentEnv()) {
  return {
    razorpay: Boolean(e.RAZORPAY_KEY_ID && e.RAZORPAY_KEY_SECRET),
    uploads: Boolean(
      e.CLOUDINARY_API_SECRET &&
        e.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME &&
        e.NEXT_PUBLIC_CLOUDINARY_API_KEY,
    ),
    ai: Boolean(e.OPENAI_API_KEY),
    email: Boolean(e.RESEND_API_KEY),
    inboundEmail: Boolean(
      e.RESEND_API_KEY && e.RESEND_WEBHOOK_SECRET && e.INBOUND_EMAIL_DOMAIN,
    ),
    whatsapp: Boolean(e.WHATSAPP_PHONE_NUMBER_ID && e.WHATSAPP_ACCESS_TOKEN),
    turnstile: Boolean(
      e.TURNSTILE_SECRET_KEY && e.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    ),
    cron: Boolean(e.CRON_SECRET),
  };
}

export const features = new Proxy(getFeatures(cachedEnv), {
  get(_target, prop: keyof ReturnType<typeof getFeatures>) {
    return getFeatures()[prop];
  },
});
