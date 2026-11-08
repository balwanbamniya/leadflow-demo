"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useTransition } from "react";
import {
  assignConversation,
  markConversationRead,
  setConversationStatus,
} from "@/actions/inbox";
import { Button } from "@/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { toast } from "@/components/ui/toast";
import { conversationStatusLabels } from "@/lib/status-maps";

export function ConversationStatusSelect({
  conversationId,
  status,
}: {
  conversationId: string;
  status: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  return (
    <NativeSelect
      aria-label="Conversation status"
      defaultValue={status}
      disabled={isPending}
      onChange={(event) => {
        const select = event.currentTarget;
        const next = select.value;
        startTransition(async () => {
          const result = await setConversationStatus(conversationId, next);
          if (!result.ok) {
            select.value = status;
            toast.add({ title: result.error ?? "Not saved", type: "error" });
            return;
          }
          toast.add({
            title: `Marked ${conversationStatusLabels[next]?.toLowerCase()}`,
            type: "success",
          });
          router.refresh();
        });
      }}
      className="w-full"
    >
      {Object.entries(conversationStatusLabels).map(([value, label]) => (
        <NativeSelectOption key={value} value={value}>
          {label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

/** Owners pick anyone; staff only see "Assign to me" on an unassigned thread. */
export function ConversationAssign({
  conversationId,
  assignedTo,
  team,
  canReassign,
  viewerId,
}: {
  conversationId: string;
  assignedTo: string | null;
  team: { id: string; name: string }[];
  canReassign: boolean;
  viewerId: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function assign(userId: string | null, onFail?: () => void) {
    startTransition(async () => {
      const result = await assignConversation(conversationId, userId);
      if (!result.ok) {
        onFail?.();
        toast.add({ title: result.error ?? "Not assigned", type: "error" });
        return;
      }
      toast.add({
        title: userId ? "Conversation assigned" : "Conversation unassigned",
        type: "success",
      });
      router.refresh();
    });
  }

  if (!canReassign) {
    if (assignedTo) {
      return (
        <p className="text-sm text-foreground">
          {team.find((member) => member.id === assignedTo)?.name ?? "Assigned"}
        </p>
      );
    }
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={isPending}
        onClick={() => assign(viewerId)}
        className="w-full"
      >
        Assign to me
      </Button>
    );
  }

  return (
    <NativeSelect
      aria-label="Assigned team member"
      defaultValue={assignedTo ?? ""}
      disabled={isPending}
      onChange={(event) => {
        const select = event.currentTarget;
        assign(select.value || null, () => {
          select.value = assignedTo ?? "";
        });
      }}
      className="w-full"
    >
      <NativeSelectOption value="">Unassigned</NativeSelectOption>
      {team.map((member) => (
        <NativeSelectOption key={member.id} value={member.id}>
          {member.name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

/** Opening a thread reads it; the list and badge catch up on refresh. */
export function MarkRead({
  conversationId,
  unread,
}: {
  conversationId: string;
  unread: number;
}) {
  const router = useRouter();
  useEffect(() => {
    if (unread === 0) return;
    markConversationRead(conversationId).then(() => router.refresh());
  }, [conversationId, unread, router]);
  return null;
}

/** New messages show up without a reload: refresh every 15 s while the tab is visible. */
export function AutoRefresh({ intervalMs = 15_000 }: { intervalMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs, router]);
  return null;
}

/** The scrolling message area, kept pinned to the newest message as the thread grows. */
export function ThreadViewport({
  count,
  children,
}: {
  count: number;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll again whenever a message arrives
  useEffect(() => {
    const element = ref.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [count]);
  return (
    <div ref={ref} className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
      {children}
    </div>
  );
}
