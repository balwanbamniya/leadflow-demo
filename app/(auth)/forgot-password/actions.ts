"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/auth";
import { clientIp, withinLimits } from "@/lib/rate-limit";

/** Always lands on the same "check your inbox" page, so it never reveals which emails have accounts. */
export async function requestPasswordReset(formData: FormData) {
  const parsed = z.email().safeParse(
    String(formData.get("email") ?? "")
      .trim()
      .toLowerCase(),
  );
  if (!parsed.success) redirect("/forgot-password?error=invalid");

  const allowed = await withinLimits([
    { key: `reset:ip:${await clientIp()}`, limit: 5, windowSeconds: 3600 },
    { key: `reset:email:${parsed.data}`, limit: 3, windowSeconds: 3600 },
  ]);
  if (!allowed) redirect("/forgot-password?error=too-many");

  await auth.api
    .requestPasswordReset({
      body: { email: parsed.data, redirectTo: "/reset-password" },
    })
    .catch((error) => console.error("Password reset request failed", error));
  redirect("/forgot-password?sent=1");
}
