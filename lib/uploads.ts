/**
 * Upload URLs arrive from the browser after a direct-to-Cloudinary upload, so
 * they're only trusted when they point at our Cloudinary account and the
 * folder the upload was signed for. Fails closed when the cloud name is unset.
 */
export function isTrustedUpload(url: string, publicId: string, folder: string) {
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim();
  if (!cloudName) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname === "res.cloudinary.com" &&
      parsed.pathname.startsWith(`/${cloudName}/`) &&
      publicId.startsWith(`${folder}/`)
    );
  } catch {
    return false;
  }
}

/** For uploads stored by URL alone (logos, avatars): our Cloudinary account, inside the expected folder. */
export function isTrustedUploadUrl(url: string, folder: string) {
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim();
  if (!cloudName) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname === "res.cloudinary.com" &&
      parsed.pathname.startsWith(`/${cloudName}/`) &&
      parsed.pathname.includes(`/${folder}/`)
    );
  } catch {
    return false;
  }
}
