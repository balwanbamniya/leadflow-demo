"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/auth";
import { WelcomeEmail } from "@/emails/welcome";
import { getBusinessSettings, toEmailBrand } from "@/lib/business";
import { sendEmail } from "@/lib/email";
import { clientIp, withinLimits } from "@/lib/rate-limit";

const signUpSchema = z
  .object({
    name: z.string().trim().min(1),
    email: z.string().trim().email(),
    password: z.string().min(8),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
  });

/** The customer CRM record is linked or created on first portal visit (lib/customer-profile.ts), not here. */
export async function signUp(formData: FormData) {
  const parsed = signUpSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    const mismatch = parsed.error.issues.some(
      (issue) => issue.path[0] === "confirmPassword",
    );
    redirect(`/signup?error=${mismatch ? "mismatch" : "invalid"}`);
  }

  const { name, email, password } = parsed.data;
  const allowed = await withinLimits([
    { key: `sign-up:ip:${await clientIp()}`, limit: 5, windowSeconds: 3600 },
  ]);
  if (!allowed) redirect("/signup?error=too-many");
  const result = await auth.api
    .signUpEmail({
      body: { name, email, password, callbackURL: "/customer-portal" },
    })
    .catch(() => null);
  if (!result) redirect("/signup?error=taken");

  const settings = await getBusinessSettings();
  await sendEmail({
    to: email,
    subject: `Welcome to ${settings.name}`,
    react: <WelcomeEmail brand={toEmailBrand(settings)} name={name} />,
  });

  redirect("/customer-portal");
}
