"use client";

import { PrinterIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Opens the browser's print dialog — "Save as PDF" there gives a clean PDF thanks to the print styles. */
export function PrintButton({ label = "Print / PDF" }: { label?: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => window.print()}
      className="print:hidden"
    >
      <PrinterIcon aria-hidden="true" />
      {label}
    </Button>
  );
}
