"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { sendPortalMessage } from "@/actions/customer-portal";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";

export function PortalMessageForm() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [body, setBody] = useState("");
  const [isPending, startTransition] = useTransition();

  return (
    <form
      ref={formRef}
      onSubmit={(event) => {
        event.preventDefault();
        if (!body.trim()) return;
        startTransition(async () => {
          const result = await sendPortalMessage(body);
          if (!result.ok) {
            toast.add({
              title: result.error ?? "Message not sent",
              type: "error",
            });
            return;
          }
          toast.add({ title: "Message sent", type: "success" });
          setBody("");
          router.refresh();
        });
      }}
      className="flex flex-col gap-2"
    >
      <Textarea
        value={body}
        onChange={(event) => setBody(event.target.value)}
        placeholder="Write a message…"
        rows={2}
      />
      <Button type="submit" disabled={isPending} className="self-end">
        {isPending ? "Sending…" : "Send"}
      </Button>
    </form>
  );
}
