"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { readTextStream } from "@/lib/read-text-stream";

export function AiSummarizeButton({ leadId }: { leadId: string }) {
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleClick() {
    setLoading(true);
    setSummary("");
    try {
      await readTextStream("/api/ai/summarize", { leadId }, setSummary);
    } catch (error) {
      toast.add({
        title: error instanceof Error ? error.message : "Summary failed",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        className="w-full justify-start"
        onClick={handleClick}
        disabled={loading}
      >
        {loading ? "Summarizing…" : "✨ Summarize Enquiry"}
      </Button>
      {summary && (
        <div className="rounded-md border border-border bg-muted/50 p-3 text-sm whitespace-pre-wrap text-foreground">
          {summary}
        </div>
      )}
    </div>
  );
}
