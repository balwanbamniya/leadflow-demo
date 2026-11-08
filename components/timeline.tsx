import { formatDate } from "@/lib/format";
import { businessTimeZone } from "@/lib/time";
import { cn } from "@/lib/utils";

const timeFormat = new Intl.DateTimeFormat("en-IN", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: businessTimeZone,
});

export type TimelineEntry = { id: string; title: string; at: Date };

/** Vertical timeline on a hairline stem with lozenge nodes. */
export function Timeline({
  entries,
  emptyText = "No activity yet.",
  className,
}: {
  entries: TimelineEntry[];
  emptyText?: string;
  className?: string;
}) {
  if (entries.length === 0) {
    return (
      <p className={cn("text-sm text-muted-foreground", className)}>
        {emptyText}
      </p>
    );
  }

  return (
    <ol className={cn("relative ml-1.5 border-l border-border", className)}>
      {entries.map((entry) => (
        <li key={entry.id} className="relative pb-5 pl-6 last:pb-0">
          <span
            aria-hidden="true"
            className="absolute top-1.5 -left-[4.5px] size-2 rotate-45 bg-card ring-1 ring-ornament"
          />
          <p className="text-sm text-foreground">{entry.title}</p>
          <time
            dateTime={entry.at.toISOString()}
            className="text-xs tabular text-muted-foreground"
          >
            {formatDate(entry.at)} · {timeFormat.format(entry.at)}
          </time>
        </li>
      ))}
    </ol>
  );
}
