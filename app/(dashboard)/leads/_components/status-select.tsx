"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { updateLeadStatus } from "@/actions/leads";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { toast } from "@/components/ui/toast";
import { leadStatusLabels } from "@/lib/status-maps";

/** Status picker; choosing "Lost" asks why first, so the pipeline report has reasons. */
export function StatusSelect({
  leadId,
  status,
  lostReason,
}: {
  leadId: string;
  status: string;
  lostReason?: string | null;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [askingReason, setAskingReason] = useState(false);
  const [reason, setReason] = useState(lostReason ?? "");

  function save(next: string, why?: string, onFail?: () => void) {
    startTransition(async () => {
      const result = await updateLeadStatus(leadId, next, why);
      if (!result.ok) {
        onFail?.();
        toast.add({
          title: result.error ?? "Status not updated",
          type: "error",
        });
        return;
      }
      setAskingReason(false);
      toast.add({ title: "Status updated", type: "success" });
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      <NativeSelect
        aria-label="Lead status"
        value={askingReason ? "lost" : status}
        disabled={isPending}
        onChange={(event) => {
          const select = event.currentTarget;
          const next = select.value;
          if (next === "lost") {
            setAskingReason(true);
            return;
          }
          setAskingReason(false);
          save(next, undefined, () => {
            select.value = status;
          });
        }}
        className="w-full"
      >
        {Object.entries(leadStatusLabels).map(([value, label]) => (
          <NativeSelectOption key={value} value={value}>
            {label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {askingReason && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            save("lost", reason);
          }}
          className="space-y-2"
        >
          <Input
            aria-label="Why was it lost?"
            placeholder="Why was it lost? e.g. went with a cheaper quote"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={300}
            autoFocus
          />
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={isPending}>
              Mark lost
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setAskingReason(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
      {status === "lost" && lostReason && !askingReason && (
        <p className="text-xs text-muted-foreground">Reason: {lostReason}</p>
      )}
    </div>
  );
}
