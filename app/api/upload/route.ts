import { NextResponse } from "next/server";
import { z } from "zod";
import { cloudinary } from "@/lib/cloudinary";
import { authorizeApi } from "@/lib/dal";
import { env, features } from "@/lib/env";
import { findScopedCustomer, isOwner } from "@/lib/permissions";
import { LOGO_FOLDER } from "@/lib/settings-options";

const IMAGE_FORMATS = "jpg,jpeg,png,webp,heic";
const FILE_FORMATS = "jpg,jpeg,png,webp,heic,pdf";

export async function POST(request: Request) {
  const authz = await authorizeApi("owner", "staff");
  if (authz.error) return authz.error;

  if (!features.uploads || !env.CLOUDINARY_API_SECRET) {
    return NextResponse.json(
      { error: "File uploads aren't configured on this deployment." },
      { status: 503 },
    );
  }

  const body = await request.json().catch(() => ({}));
  const rawFolder = typeof body.folder === "string" ? body.folder.trim() : "";

  let folder = "leadflow/uploads";
  let allowedFormats = FILE_FORMATS;

  if (rawFolder === LOGO_FOLDER) {
    if (!isOwner(authz.user)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    folder = LOGO_FOLDER;
    allowedFormats = IMAGE_FORMATS;
  } else if (rawFolder.startsWith("leadflow/avatars/")) {
    const targetUserId = rawFolder.slice("leadflow/avatars/".length);
    if (targetUserId !== authz.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    folder = rawFolder;
    allowedFormats = IMAGE_FORMATS;
  } else if (rawFolder.startsWith("leadflow/customers/")) {
    const customerId = rawFolder.slice("leadflow/customers/".length);
    if (
      !z.uuid().safeParse(customerId).success ||
      !(await findScopedCustomer(authz.user, customerId))
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    folder = rawFolder;
    allowedFormats = FILE_FORMATS;
  } else if (rawFolder && rawFolder !== "leadflow/uploads") {
    return NextResponse.json(
      { error: "Invalid upload folder" },
      { status: 400 },
    );
  }

  const timestamp = Math.round(Date.now() / 1000);
  const params = { allowed_formats: allowedFormats };
  const signature = cloudinary.utils.api_sign_request(
    { timestamp, folder, ...params },
    env.CLOUDINARY_API_SECRET,
  );

  return NextResponse.json({
    signature,
    timestamp,
    folder,
    params,
    cloudApiKey: env.NEXT_PUBLIC_CLOUDINARY_API_KEY,
    cloudName: env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  });
}
