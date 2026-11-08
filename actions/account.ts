"use server";

import { APIError } from "better-auth";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/auth";
import { requireRole } from "@/lib/dal";
import { isTrustedUploadUrl } from "@/lib/uploads";

export type ProfileFormState = {
  errors?: Record<string, string[]>;
  ok?: boolean;
};

const profileSchema = z.object({
  name: z.string().trim().min(1),
  image: z.string().trim().url().optional().or(z.literal("")),
});

export async function updateProfile(
  _prevState: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const user = await requireRole("owner", "staff");

  const parsed = profileSchema.safeParse({
    name: formData.get("name"),
    image: formData.get("image") || "",
  });
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }
  if (
    parsed.data.image &&
    !isTrustedUploadUrl(parsed.data.image, `leadflow/avatars/${user.id}`)
  ) {
    return {
      errors: { image: ["Upload the avatar using the file picker above."] },
    };
  }

  await auth.api.updateUser({
    body: {
      name: parsed.data.name,
      image: parsed.data.image || undefined,
    },
    headers: await headers(),
  });
  revalidatePath("/", "layout");

  return { ok: true };
}

export type PasswordFormState = {
  errors?: Record<string, string[]>;
  ok?: boolean;
  error?: string;
};

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export async function changePassword(
  _prevState: PasswordFormState,
  formData: FormData,
): Promise<PasswordFormState> {
  const user = await requireRole("owner", "staff", "customer");
  if (
    process.env.DEMO_SEED === "1" &&
    user.email.toLowerCase().endsWith("@demo.com")
  ) {
    return { error: "Password changes are disabled in the public demo." };
  }

  const parsed = passwordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  try {
    await auth.api.changePassword({
      body: {
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
      },
      headers: await headers(),
    });
  } catch (err) {
    if (err instanceof APIError) {
      return { error: err.message };
    }
    return { error: "Could not update password." };
  }

  return { ok: true };
}
