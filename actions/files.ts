"use server";

import { eq } from "drizzle-orm";
import { updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { files } from "@/db/schema";
import type { ActionState } from "@/lib/action-state";
import { logActivity } from "@/lib/audit";
import { cloudinary } from "@/lib/cloudinary";
import { requireRole } from "@/lib/dal";
import { features } from "@/lib/env";
import { findScopedCustomer, findScopedLead, isOwner } from "@/lib/permissions";
import { isTrustedUpload } from "@/lib/uploads";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export type UploadFileState = {
  error?: string;
  ok?: boolean;
};

export async function uploadCustomerFile(
  _prevState: UploadFileState,
  formData: FormData,
): Promise<UploadFileState> {
  const user_ = await requireRole("owner", "staff");

  const customerId = String(formData.get("customerId") ?? "");
  if (
    !z.string().uuid().safeParse(customerId).success ||
    !(await findScopedCustomer(user_, customerId))
  ) {
    return { error: "Invalid customer" };
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Please choose a file" };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { error: "Files can be up to 10 MB" };
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const dataUri = `data:${file.type || "application/octet-stream"};base64,${buffer.toString("base64")}`;
  const uploadResult = await cloudinary.uploader.upload(dataUri, {
    folder: `leadflow/customers/${customerId}`,
    resource_type: "auto",
  });

  await db.insert(files).values({
    customerId,
    uploadedBy: user_.id,
    name: file.name,
    url: uploadResult.secure_url,
    cloudinaryId: uploadResult.public_id,
    mimeType: file.type || "application/octet-stream",
    sizeBytes: file.size,
  });

  await logActivity(user_.id, "customer", customerId, "file_uploaded", {
    name: file.name,
  });
  updateTag(`customer-${customerId}`);

  return { ok: true };
}

const recordUploadedFileSchema = z.object({
  customerId: z.string().uuid(),
  name: z.string().trim().min(1),
  url: z.string().url(),
  publicId: z.string().trim().min(1),
  mimeType: z.string().trim().min(1),
  sizeBytes: z.number().int().nonnegative(),
});

export async function recordUploadedFile(
  input: z.infer<typeof recordUploadedFileSchema>,
): Promise<UploadFileState> {
  const user_ = await requireRole("owner", "staff");

  const parsed = recordUploadedFileSchema.safeParse(input);
  if (!parsed.success) {
    return { error: "Invalid file data" };
  }
  if (!(await findScopedCustomer(user_, parsed.data.customerId))) {
    return { error: "Invalid customer" };
  }
  if (
    !isTrustedUpload(
      parsed.data.url,
      parsed.data.publicId,
      `leadflow/customers/${parsed.data.customerId}`,
    )
  ) {
    return { error: "That file didn't come from our upload service." };
  }

  await db.insert(files).values({
    customerId: parsed.data.customerId,
    uploadedBy: user_.id,
    name: parsed.data.name,
    url: parsed.data.url,
    cloudinaryId: parsed.data.publicId,
    mimeType: parsed.data.mimeType,
    sizeBytes: parsed.data.sizeBytes,
  });

  await logActivity(
    user_.id,
    "customer",
    parsed.data.customerId,
    "file_uploaded",
    { name: parsed.data.name },
  );
  updateTag(`customer-${parsed.data.customerId}`);

  return { ok: true };
}

/** Cloudinary keeps images, video and everything else ("raw") in separate stores. */
function resourceType(mimeType: string) {
  if (mimeType.startsWith("image/") || mimeType === "application/pdf") {
    return "image";
  }
  if (mimeType.startsWith("video/") || mimeType.startsWith("audio/")) {
    return "video";
  }
  return "raw";
}

/** Removes a file record and its Cloudinary copy. The uploader or the owner may do it. */
export async function deleteFile(
  fileId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const user_ = await requireRole("owner", "staff");
  const parsed = z.uuid().safeParse(fileId);
  if (!parsed.success) return { error: "File not found." };

  const file = await db.query.files.findFirst({
    where: eq(files.id, parsed.data),
  });
  if (!file) return { error: "File not found." };
  const inScope = file.customerId
    ? await findScopedCustomer(user_, file.customerId)
    : file.leadId
      ? await findScopedLead(user_, file.leadId)
      : null;
  if (!inScope) return { error: "File not found." };
  if (!isOwner(user_) && file.uploadedBy !== user_.id) {
    return {
      error: "Only the person who uploaded it (or the owner) can delete it.",
    };
  }

  await db.delete(files).where(eq(files.id, file.id));
  if (file.cloudinaryId && features.uploads) {
    // The record is gone either way; a failed remote delete is only logged.
    await cloudinary.uploader
      .destroy(file.cloudinaryId, {
        resource_type: resourceType(file.mimeType),
        invalidate: true,
      })
      .catch((error: unknown) =>
        console.error("Cloudinary delete failed", error),
      );
  }

  await logActivity(
    user_.id,
    file.customerId ? "customer" : "lead",
    (file.customerId ?? file.leadId) as string,
    "file_deleted",
    { name: file.name },
  );
  if (file.customerId) updateTag(`customer-${file.customerId}`);
  if (file.leadId) updateTag(`lead-${file.leadId}`);
  return { ok: true };
}
