import {
  AlertCircleIcon,
  CheckCheckIcon,
  CheckIcon,
  ClockIcon,
  PaperclipIcon,
} from "lucide-react";
import type { MessageAttachment } from "@/db/schema";
import { formatDate, formatTime } from "@/lib/format";
import { businessDayKey } from "@/lib/time";
import { cn } from "@/lib/utils";

export type ThreadMessage = {
  id: string;
  direction: "inbound" | "outbound";
  body: string;
  subject: string | null;
  status: string;
  error: string | null;
  templateName: string | null;
  attachments: MessageAttachment[];
  createdAt: Date;
  sender: { name: string } | null;
};

const bubbleClass =
  "max-w-[85%] sm:max-w-[75%] px-4 py-2.5 text-sm rounded-lg shadow-xs";
const bubbleIn = "rounded-tl-sm bg-muted text-foreground";
const bubbleOut = "rounded-tr-sm bg-accent text-accent-foreground";
const daySeparatorClass =
  "my-4 flex items-center gap-3 eyebrow text-muted-foreground before:h-px before:flex-1 before:bg-hairline after:h-px after:flex-1 after:bg-hairline";

function DeliveryTick({ status }: { status: string }) {
  const label = `Status: ${status}`;
  switch (status) {
    case "queued":
      return <ClockIcon className="size-3.5" aria-label={label} />;
    case "sent":
      return <CheckIcon className="size-3.5" aria-label={label} />;
    case "delivered":
      return <CheckCheckIcon className="size-3.5" aria-label={label} />;
    case "read":
      return (
        <CheckCheckIcon className="size-3.5 text-info" aria-label={label} />
      );
    case "failed":
      return (
        <AlertCircleIcon
          className="size-3.5 text-destructive"
          aria-label={label}
        />
      );
    default:
      return null;
  }
}

function Attachments({ files }: { files: MessageAttachment[] }) {
  if (files.length === 0) return null;
  return (
    <ul className="mt-2 space-y-2">
      {files.map((file) => (
        <li key={file.url}>
          {file.contentType.startsWith("image/") ? (
            <a href={file.url} target="_blank" rel="noreferrer">
              {/* biome-ignore lint/performance/noImgElement: remote Cloudinary media of unknown size */}
              <img
                src={file.url}
                alt={file.name}
                className="max-h-56 rounded-md ring-1 ring-border/60"
              />
            </a>
          ) : (
            <a
              href={file.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-link hover:underline"
            >
              <PaperclipIcon className="size-3.5" aria-hidden="true" />
              {file.name}
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Chat bubbles grouped by day; outbound shows who sent it and WhatsApp-style ticks. */
export function MessageThread({
  messages,
  contactName,
}: {
  messages: ThreadMessage[];
  contactName: string;
}) {
  if (messages.length === 0) {
    return (
      <p className="py-10 text-center font-nouveau text-sm italic text-muted-foreground">
        No messages yet — say hello below.
      </p>
    );
  }

  let lastDay = "";
  return (
    <ol className="space-y-3">
      {messages.map((message) => {
        const day = businessDayKey(message.createdAt);
        const showDay = day !== lastDay;
        lastDay = day;
        const outbound = message.direction === "outbound";
        const author = outbound
          ? (message.sender?.name ?? "Auto-reply")
          : (message.sender?.name ?? contactName);
        return (
          <li key={message.id}>
            {showDay && (
              <p className={daySeparatorClass}>
                {formatDate(message.createdAt)}
              </p>
            )}
            <div
              className={cn("flex", outbound ? "justify-end" : "justify-start")}
            >
              <div
                className={cn(
                  bubbleClass,
                  outbound ? bubbleOut : bubbleIn,
                  message.status === "failed" && "ring-1 ring-destructive/40",
                )}
              >
                {message.subject && (
                  <p className="mb-1 font-semibold">{message.subject}</p>
                )}
                <p className="whitespace-pre-wrap break-words">
                  {message.body}
                </p>
                <Attachments files={message.attachments} />
                <p className="mt-1.5 flex items-center justify-end gap-1.5 text-[0.6875rem] text-muted-foreground">
                  <span className="truncate">{author}</span>
                  {message.templateName && <span>· template</span>}
                  <span aria-hidden="true">·</span>
                  <time
                    dateTime={message.createdAt.toISOString()}
                    className="tabular"
                  >
                    {formatTime(message.createdAt)}
                  </time>
                  {outbound && <DeliveryTick status={message.status} />}
                </p>
                {message.status === "failed" && message.error && (
                  <p className="mt-1 text-xs text-destructive">
                    Not delivered: {message.error}
                  </p>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
