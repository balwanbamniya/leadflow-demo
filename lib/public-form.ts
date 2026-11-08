import "server-only";

import { HONEYPOT_FIELD } from "@/lib/public-form-fields";
import { clientIp, withinLimits } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/turnstile";

/**
 * Shared spam defences for anonymous forms: honeypot, Turnstile (when
 * configured) and a per-network rate limit. Returns a message to show, or
 * null when the submission may proceed.
 */
export async function guardPublicSubmission(
  formData: FormData,
  scope: string,
  { limit = 5, windowSeconds = 600 } = {},
) {
  if (String(formData.get(HONEYPOT_FIELD) ?? "").trim()) {
    return "Something went wrong — please try again.";
  }
  const ip = await clientIp();
  const allowed = await withinLimits([
    { key: `${scope}:ip:${ip}`, limit, windowSeconds },
  ]);
  if (!allowed) {
    return "Too many requests from your network — please try again in a few minutes.";
  }
  const token = formData.get("cf-turnstile-response");
  if (!(await verifyTurnstile(typeof token === "string" ? token : null, ip))) {
    return "Please complete the security check.";
  }
  return null;
}
