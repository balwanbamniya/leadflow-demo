"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/auth";

const resetSchema = z
  .object({
    token: z.string().min(1),
    password: z.string().min(8),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
  });

export async function resetPassword(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const parsed = resetSchema.safeParse({
    token,
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  const back = (error: string) =>
    `/reset-password?token=${encodeURIComponent(token)}&error=${error}`;
  if (!parsed.success) {
    const mismatch = parsed.error.issues.some(
      (issue) => issue.path[0] === "confirmPassword",
    );
    redirect(back(mismatch ? "mismatch" : "short"));
  }

  const result = await auth.api
    .resetPassword({
      body: { token: parsed.data.token, newPassword: parsed.data.password },
    })
    .catch(() => null);
  if (!result) redirect("/reset-password?error=INVALID_TOKEN");
  redirect("/login?reset=1");
}
