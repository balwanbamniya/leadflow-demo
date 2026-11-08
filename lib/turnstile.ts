import "server-only";
import { env, features } from "@/lib/env";

export function isTurnstileConfigured() {
  return features.turnstile;
}

/**
 * Cloudflare Turnstile check for public forms. Without keys (local dev, the
 * demo) it passes, and the honeypot plus rate limits still apply.
 */
export async function verifyTurnstile(token: string | null, ip: string) {
  if (!isTurnstileConfigured() || !env.TURNSTILE_SECRET_KEY) return true;
  if (!token) return false;
  try {
    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: new URLSearchParams({
          secret: env.TURNSTILE_SECRET_KEY,
          response: token,
          remoteip: ip,
        }),
      },
    );
    const result = (await response.json()) as { success?: boolean };
    return result.success === true;
  } catch (error) {
    console.error("Turnstile verification failed", error);
    return false;
  }
}
