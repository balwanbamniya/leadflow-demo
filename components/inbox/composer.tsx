"use client";

import { SendHorizontalIcon, SparklesIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { sendReply } from "@/actions/inbox";
import { Button } from "@/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import type { ActionState } from "@/lib/action-state";
import { renderTemplate, type TemplateVariables } from "@/lib/channels/parse";
import { readTextStream } from "@/lib/read-text-stream";

export type ComposerTemplate = {
  id: string;
  name: string;
  body: string;
  /** Linked to an approved Meta template, so it can go outside the 24-hour window. */
  approved: boolean;
};

const initialState: ActionState = {};

const LINKS: { key: keyof TemplateVariables; label: string }[] = [
  { key: "booking_link", label: "Booking link" },
  { key: "quote_link", label: "Quote link" },
  { key: "pay_link", label: "Pay link" },
];

/**
 * Reply box: canned replies, one-click links and an AI suggestion. On
 * WhatsApp past the 24-hour window only approved templates can be sent, so
 * free text is locked until one is picked.
 */
export function Composer({
  conversationId,
  channel,
  windowOpen,
  optedOut,
  templates,
  variables,
  aiEnabled,
}: {
  conversationId: string;
  channel: "whatsapp" | "email" | "portal";
  windowOpen: boolean;
  optedOut: boolean;
  templates: ComposerTemplate[];
  variables: TemplateVariables;
  aiEnabled: boolean;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [body, setBody] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [suggesting, setSuggesting] = useState(false);
  const [state, formAction, isPending] = useActionState(
    sendReply.bind(null, conversationId),
    initialState,
  );

  const templatesOnly = channel === "whatsapp" && !windowOpen;
  const selected = templates.find((template) => template.id === templateId);
  const lockedToTemplate = templatesOnly && Boolean(selected?.approved);
  const choices = templatesOnly
    ? templates.filter((template) => template.approved)
    : templates;

  // biome-ignore lint/correctness/useExhaustiveDependencies: react to each new action result only
  useEffect(() => {
    if (state.ok) {
      setBody("");
      setTemplateId("");
      if (state.warning) toast.add({ title: state.warning, type: "warning" });
      router.refresh();
    } else if (state.error) {
      toast.add({ title: state.error, type: "error" });
      router.refresh();
    }
  }, [state]);

  function pickTemplate(id: string) {
    setTemplateId(id);
    const template = templates.find((entry) => entry.id === id);
    if (template) setBody(renderTemplate(template.body, variables));
  }

  async function suggest() {
    setSuggesting(true);
    try {
      await readTextStream(
        "/api/ai/suggest-reply",
        { conversationId },
        (text) => setBody(text),
      );
    } catch (error) {
      toast.add({
        title: error instanceof Error ? error.message : "No suggestion",
        type: "error",
      });
    } finally {
      setSuggesting(false);
    }
  }

  if (optedOut) {
    return (
      <p className="rounded-md bg-muted px-4 py-3 text-sm text-muted-foreground">
        This contact sent STOP, so WhatsApp messages are blocked until they
        write START.
      </p>
    );
  }

  const canSend =
    !isPending &&
    body.trim().length > 0 &&
    (!templatesOnly || lockedToTemplate);

  return (
    <form ref={formRef} action={formAction} className="space-y-3">
      <input type="hidden" name="templateId" value={templateId} />
      {templatesOnly && (
        <p className="rounded-md bg-warning/10 px-3 py-2 text-xs text-warning">
          Their last WhatsApp message was over 24 hours ago, so WhatsApp only
          allows an approved template until they reply.
          {choices.length === 0 &&
            " Link a canned reply to a Meta template under Settings → Inbox."}
        </p>
      )}
      <Textarea
        name="body"
        value={body}
        onChange={(event) => {
          setBody(event.target.value);
          if (!templatesOnly) setTemplateId("");
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            if (canSend) formRef.current?.requestSubmit();
          }
        }}
        readOnly={templatesOnly}
        rows={3}
        aria-label="Reply"
        placeholder={
          templatesOnly
            ? "Pick an approved template below"
            : channel === "email"
              ? "Write an email reply…"
              : "Write a message…"
        }
        className="resize-y"
      />
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect
          aria-label="Canned reply"
          value={templateId}
          onChange={(event) => pickTemplate(event.target.value)}
          className="w-full sm:w-56"
        >
          <NativeSelectOption value="">Canned reply…</NativeSelectOption>
          {choices.map((template) => (
            <NativeSelectOption key={template.id} value={template.id}>
              {template.name}
              {channel === "whatsapp" && template.approved ? " ✓" : ""}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        {!templatesOnly &&
          LINKS.filter((link) => variables[link.key]).map((link) => (
            <Button
              key={link.key}
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                setBody(
                  (current) =>
                    `${current}${current && !current.endsWith(" ") ? " " : ""}${variables[link.key]}`,
                )
              }
            >
              + {link.label}
            </Button>
          ))}
        {aiEnabled && !templatesOnly && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={suggest}
            disabled={suggesting}
          >
            <SparklesIcon aria-hidden="true" />
            {suggesting ? "Thinking…" : "Suggest reply"}
          </Button>
        )}
        <Button type="submit" disabled={!canSend} className="ml-auto">
          <SendHorizontalIcon aria-hidden="true" />
          {isPending ? "Sending…" : "Send"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Ctrl/⌘ + Enter to send
        {channel === "email" &&
          " · goes out by email and threads in their inbox"}
        {channel === "portal" && " · shows in their client portal"}
      </p>
    </form>
  );
}
