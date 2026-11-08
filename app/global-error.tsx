"use client";

import "./globals.css";
import { ErrorFallback } from "@/components/error-fallback";

/** Replaces the root layout when it fails, so it brings its own document and styles. */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-background font-sans text-foreground antialiased">
        <title>Something went wrong — LeadFlow</title>
        <ErrorFallback error={error} retry={retry} />
      </body>
    </html>
  );
}
