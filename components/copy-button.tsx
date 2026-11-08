"use client";

import { CheckIcon, CopyIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.add({ title: `${label} copied`, type: "success" });
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.add({ title: "Couldn't copy to clipboard", type: "error" });
    }
  }

  return (
    <Button variant="outline" size="xs" onClick={copy}>
      {copied ? (
        <CheckIcon aria-hidden="true" />
      ) : (
        <CopyIcon aria-hidden="true" />
      )}
      {copied ? "Copied" : `Copy ${label.toLowerCase()}`}
    </Button>
  );
}
