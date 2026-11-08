"use client";

import { useRouter } from "next/navigation";
import { recordUploadedFile } from "@/actions/files";
import { FileUpload, type UploadedFile } from "@/components/file-upload";
import { toast } from "@/components/ui/toast";

export function FileUploadForm({ customerId }: { customerId: string }) {
  const router = useRouter();

  async function handleUploadComplete(result: UploadedFile) {
    const state = await recordUploadedFile({
      customerId,
      name: result.name,
      url: result.url,
      publicId: result.publicId,
      mimeType: result.mimeType,
      sizeBytes: result.sizeBytes,
    });

    if (state.ok) {
      toast.add({ title: "File uploaded", type: "success" });
      router.refresh();
    } else {
      toast.add({ title: state.error ?? "Upload failed", type: "error" });
    }
  }

  return (
    <FileUpload
      folder={`leadflow/customers/${customerId}`}
      onUploadComplete={handleUploadComplete}
    />
  );
}
