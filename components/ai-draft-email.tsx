"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { sendLeadFollowupEmail } from "@/actions/leads";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { readTextStream } from "@/lib/read-text-stream";

export function AiDraftEmail({ leadId }: { leadId: string }) {
  const router = useRouter();
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);

  async function handleDraft() {
    setLoading(true);
    setDraft("");
    try {
      await readTextStream("/api/ai/draft-email", { leadId }, setDraft);
    } catch (error) {
      toast.add({
        title: error instanceof Error ? error.message : "Draft failed",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleSend() {
    setSending(true);
    const result = await sendLeadFollowupEmail(leadId, draft);
    setSending(false);

    if (result?.ok) {
      toast.add({ title: "Email sent", type: "success" });
      router.refresh();
    } else {
      toast.add({ title: result?.error ?? "Failed to send", type: "error" });
    }
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        className="w-full justify-start"
        onClick={handleDraft}
        disabled={loading}
      >
        {loading ? "Drafting…" : "✨ Draft Follow-up"}
      </Button>
      {draft && (
        <>
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={8}
          />
          <Button
            type="button"
            onClick={handleSend}
            disabled={sending || !draft.trim()}
          >
            {sending ? "Sending…" : "Send"}
          </Button>
        </>
      )}
    </div>
  );
}
