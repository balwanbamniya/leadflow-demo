import Link from "next/link";
import { type GridEvent, placeEvents } from "@/lib/calendar-layout";
import { todayKey } from "@/lib/time";
import { cn } from "@/lib/utils";

export type TimeGridEvent = GridEvent & {
  title: string;
  status: string;
  customerName: string | null;
  staffName: string | null;
  timeLabel: string;
};

/** Pixels per hour; the grid's height follows the opening hours. */
const HOUR_PX = 56;

const dayHeading = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  timeZone: "UTC",
});

const eventBase =
  "absolute overflow-hidden rounded-sm border-l-2 px-1.5 py-1 text-xs leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const eventTone: Record<string, string> = {
  scheduled:
    "border-primary bg-accent text-accent-foreground hover:bg-secondary",
  confirmed:
    "border-primary bg-accent text-accent-foreground hover:bg-secondary",
  pending: "border-dashed border-primary bg-card text-foreground",
  completed: "border-muted-foreground/40 bg-muted text-muted-foreground",
  cancelled:
    "border-muted-foreground/40 bg-transparent text-muted-foreground line-through",
  no_show: "border-warning/60 bg-transparent text-muted-foreground",
};

/** Week or day view: a column per day, bookings sized by duration, overlaps side by side. */
export function TimeGridCalendar({
  days,
  events,
  hours,
}: {
  days: string[];
  events: TimeGridEvent[];
  hours: [number, number];
}) {
  const [startHour, endHour] = hours;
  const placed = placeEvents(events, startHour, endHour);
  const today = todayKey();
  const hourMarks = Array.from(
    { length: endHour - startHour },
    (_, index) => startHour + index,
  );
  const gridHeight = (endHour - startHour) * HOUR_PX;

  return (
    <div className="overflow-x-auto rounded-lg bg-card ring-1 ring-border/70">
      <div className={cn(days.length > 1 ? "min-w-[760px]" : "min-w-0")}>
        <div
          className="grid border-b border-foreground/75"
          style={{
            gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(0, 1fr))`,
          }}
        >
          <div />
          {days.map((day) => (
            <div
              key={day}
              className={cn(
                "px-2 py-2.5 eyebrow",
                day === today ? "text-primary" : "text-muted-foreground",
              )}
            >
              {dayHeading.format(new Date(`${day}T12:00:00Z`))}
            </div>
          ))}
        </div>
        <div
          className="relative grid"
          style={{
            gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(0, 1fr))`,
            height: gridHeight,
          }}
        >
          <div className="relative">
            {hourMarks.map((hour) => (
              <span
                key={hour}
                className="absolute right-2 -translate-y-1/2 text-[0.6875rem] tabular text-muted-foreground first:translate-y-0"
                style={{ top: (hour - startHour) * HOUR_PX }}
              >
                {String(hour).padStart(2, "0")}:00
              </span>
            ))}
          </div>
          {days.map((day) => (
            <div
              key={day}
              className={cn(
                "relative border-l border-hairline",
                day === today && "bg-accent/30",
              )}
            >
              {hourMarks.map((hour) => (
                <div
                  key={hour}
                  aria-hidden="true"
                  className="absolute inset-x-0 border-t border-hairline/70"
                  style={{ top: (hour - startHour) * HOUR_PX }}
                />
              ))}
              {placed
                .filter((event) => event.day === day)
                .map((event) => (
                  <Link
                    key={event.id}
                    href={`/appointments/${event.id}`}
                    title={`${event.timeLabel} · ${event.customerName ?? event.title} (${event.status})`}
                    className={cn(eventBase, eventTone[event.status])}
                    style={{
                      top: (event.top / 60) * HOUR_PX,
                      height: (event.height / 60) * HOUR_PX - 2,
                      left: `calc(${(event.lane / event.lanes) * 100}% + 2px)`,
                      width: `calc(${100 / event.lanes}% - 4px)`,
                    }}
                  >
                    <span className="block truncate font-semibold">
                      {event.customerName ?? event.title}
                    </span>
                    <span className="block truncate tabular opacity-80">
                      {event.timeLabel}
                      {event.staffName ? ` · ${event.staffName}` : ""}
                    </span>
                  </Link>
                ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
