import type { Metadata } from "next";
import type { ReactNode } from "react";
import { EmbedResizer } from "@/components/site/embed-resizer";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Chrome-less shell for widgets embedded on a client's own website. */
export default function EmbedLayout({ children }: { children: ReactNode }) {
  return (
    <div className="bg-background p-4 sm:p-6">
      {children}
      <EmbedResizer />
    </div>
  );
}
