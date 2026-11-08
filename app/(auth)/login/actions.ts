"use server";

import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { clientIp, withinLimits } from "@/lib/rate-limit";
import { postLoginPath } from "@/lib/redirects";

const TEN_MINUTES = 600;

export async function signIn(formData: FormData) {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "");
  const back = (error: string) =>
    next
      ? `/login?error=${error}&next=${encodeURIComponent(next)}`
      : `/login?error=${error}`;
  if (!email || !password) redirect(back("invalid"));

  // Server actions call better-auth directly, bypassing its HTTP rate limiter.
  const allowed = await withinLimits([
    {
      key: `sign-in:ip:${await clientIp()}`,
      limit: 20,
      windowSeconds: TEN_MINUTES,
    },
    { key: `sign-in:email:${email}`, limit: 8, windowSeconds: TEN_MINUTES },
  ]);
  if (!allowed) redirect(back("too-many"));

  const result = await auth.api
    .signInEmail({ body: { email, password } })
    .catch(() => null);
  if (!result) redirect(back("invalid"));
  redirect(postLoginPath(next, result.user.role));
}
