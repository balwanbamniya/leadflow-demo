"use client";

import { FileIcon, UploadIcon, XIcon } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

export type UploadedFile = {
  url: string;
  publicId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
};

type FileUploadProps = {
  folder: string;
  onUploadComplete: (result: UploadedFile) => void;
  accept?: string;
  /** Where to get a Cloudinary signature; the public intake form uses its own rate-limited signer. */
  signEndpoint?: string;
  /** Larger files are refused before uploading. */
  maxBytes?: number;
  /** Clear back to the drop zone after each upload, for adding several files. */
  resetAfterUpload?: boolean;
};

type SignedUpload = {
  signature: string;
  timestamp: number;
  folder: string;
  cloudApiKey: string;
  cloudName: string;
  /** Extra signed upload parameters, e.g. allowed formats. */
  params?: Record<string, string>;
};

const dropZoneClass =
  "flex w-full flex-col items-center justify-center gap-2 p-6 text-sm text-muted-foreground rounded-lg border border-dashed transition-colors";

function uploadToCloudinary(
  file: File,
  signed: SignedUpload,
  onProgress: (percent: number) => void,
): Promise<{ secure_url: string; public_id: string }> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("api_key", signed.cloudApiKey);
    formData.append("timestamp", String(signed.timestamp));
    formData.append("signature", signed.signature);
    formData.append("folder", signed.folder);
    for (const [key, value] of Object.entries(signed.params ?? {})) {
      formData.append(key, value);
    }

    const xhr = new XMLHttpRequest();
    xhr.open(
      "POST",
      `https://api.cloudinary.com/v1_1/${signed.cloudName}/auto/upload`,
    );

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(JSON.parse(xhr.responseText));
      } else {
        reject(new Error("Upload failed"));
      }
    };
    xhr.onerror = () => reject(new Error("Upload failed"));

    xhr.send(formData);
  });
}

export function FileUpload({
  folder,
  onUploadComplete,
  accept,
  signEndpoint = "/api/upload",
  maxBytes,
  resetAfterUpload = false,
}: FileUploadProps) {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<"idle" | "uploading" | "done" | "error">(
    "idle",
  );
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function reset() {
    setFile(null);
    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return null;
    });
    setProgress(0);
    setStatus("idle");
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function handleFile(selected: File) {
    if (maxBytes && selected.size > maxBytes) {
      setStatus("error");
      setFile(selected);
      setError(`That file is over ${Math.round(maxBytes / 1024 / 1024)} MB.`);
      return;
    }
    setFile(selected);
    setError(null);
    setStatus("uploading");
    setProgress(0);
    if (selected.type.startsWith("image/")) {
      setPreviewUrl(URL.createObjectURL(selected));
    } else {
      setPreviewUrl(null);
    }

    try {
      const signRes = await fetch(signEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folder }),
      });
      if (!signRes.ok) throw new Error("Could not get upload signature");
      const signed: SignedUpload = await signRes.json();

      const result = await uploadToCloudinary(selected, signed, setProgress);

      setStatus("done");
      if (resetAfterUpload) reset();
      onUploadComplete({
        url: result.secure_url,
        publicId: result.public_id,
        name: selected.name,
        mimeType: selected.type || "application/octet-stream",
        sizeBytes: selected.size,
      });
    } catch {
      setStatus("error");
      setError("Upload failed. Please try again.");
    }
  }

  return (
    <div className="space-y-3">
      {!file ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) handleFile(dropped);
          }}
          className={cn(
            dropZoneClass,
            isDragging ? "border-primary bg-muted/50" : "border-border",
          )}
        >
          <UploadIcon className="size-5" />
          <span>Drag and drop a file, or click to browse</span>
        </button>
      ) : (
        <div className="flex items-center gap-3 rounded-lg border border-border p-3">
          {previewUrl ? (
            // biome-ignore lint/performance/noImgElement: local blob preview, not worth next/image
            <img
              src={previewUrl}
              alt={file.name}
              className="size-12 rounded-md object-cover"
            />
          ) : (
            <FileIcon className="size-8 shrink-0 text-muted-foreground" />
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <p className="truncate text-sm font-medium">{file.name}</p>
            {status === "uploading" && <Progress value={progress} />}
            {status === "done" && (
              <p className="text-xs text-muted-foreground">Uploaded</p>
            )}
            {status === "error" && (
              <p className="text-xs text-destructive">{error}</p>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={reset}
            aria-label="Remove file"
          >
            <XIcon className="size-4" />
          </Button>
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const selected = e.target.files?.[0];
          if (selected) handleFile(selected);
        }}
      />
    </div>
  );
}
