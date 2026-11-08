import { NextResponse } from "next/server";
import { cloudinary } from "@/lib/cloudinary";
import { env, features } from "@/lib/env";
import { clientIp, withinLimits } from "@/lib/rate-limit";

const INTAKE_FOLDER = /^leadflow\/public-intake\/[0-9a-f-]{36}$/;
const ALLOWED_FORMATS = "jpg,jpeg,png,webp,heic,pdf";

/**
 * Signs uploads for the public quote form. Each form gets its own folder
 * (returned on first use, then reused), only images and PDFs are accepted,
 * and signing is rate-limited per network.
 */
export async function POST(request: Request) {
  if (!features.uploads || !env.CLOUDINARY_API_SECRET) {
    return NextResponse.json(
      { error: "Photo uploads aren't available right now." },
      { status: 503 },
    );
  }
  const allowed = await withinLimits([
    {
      key: `intake-upload:ip:${await clientIp()}`,
      limit: 20,
      windowSeconds: 600,
    },
  ]);
  if (!allowed) {
    return NextResponse.json({ error: "Too many uploads" }, { status: 429 });
  }

  const body = await request.json().catch(() => ({}));
  const folder =
    typeof body.folder === "string" && INTAKE_FOLDER.test(body.folder)
      ? body.folder
      : `leadflow/public-intake/${crypto.randomUUID()}`;
  const timestamp = Math.round(Date.now() / 1000);
  const params = { allowed_formats: ALLOWED_FORMATS };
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
