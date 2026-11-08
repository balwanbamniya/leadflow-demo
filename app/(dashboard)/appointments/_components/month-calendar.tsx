import Link from "next/link";
import { todayKey } from "@/lib/time";
import { cn } from "@/lib/utils";

export type CalendarAppointment = {
  id: string;
  title: string;
  status: string;
  startTime: Date;
  customerName: string | null;
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const cellClass =
  "min-h-[104px] p-1.5 border-r border-b border-hairline [&:nth-child(7n)]:border-r-0 sm:p-2";

const dayNumberClass =
  "mb-1 inline-flex size-7 items-center justify-center font-display text-sm font-semibold tabular";

const eventClass =
  "block truncate px-1.5 py-0.5 text-xs font-medium border-l-2 border-primary rounded-r-sm bg-accent text-accent-foreground hover:bg-secondary";

/** Closed appointments stay visible but recede, so the day's live work stands out. */
const eventStatusClass: Record<string, string> = {
  completed: "border-muted-foreground/40 bg-muted text-muted-foreground",
  cancelled:
    "border-muted-foreground/40 bg-transparent text-muted-foreground line-through",
  pending: "border-dashed border-l-2 bg-transparent text-foreground",
  no_show: "border-warning/60 bg-transparent text-muted-foreground",
};

/** Pure calendar arithmetic for grid cells — timezone-free by construction. */
function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Swiss month grid: hairline cells, display-type day numbers, cobalt-ruled events. */
export function MonthCalendar({
  month,
  cellsByDate,
}: {
  month: string;
  cellsByDate: Map<string, CalendarAppointment[]>;
}) {
  const [year, monthNumber] = month.split("-").map(Number);
  const monthIndex = monthNumber - 1;

  const firstOfMonth = new Date(year, monthIndex, 1);
  const gridStart = new Date(year, monthIndex, 1 - firstOfMonth.getDay());

  const cells = Array.from({ length: 42 }, (_, i) => {
    const date = new Date(
      gridStart.getFullYear(),
      gridStart.getMonth(),
      gridStart.getDate() + i,
    );
    return date;
  });

  const today = todayKey();

  return (
    <div className="overflow-x-auto rounded-lg bg-card ring-1 ring-border/70">
      <div className="min-w-[640px]">
        <div className="grid grid-cols-7 border-b border-foreground/75">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="px-2 py-2.5 eyebrow text-muted-foreground"
            >
              {day}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((date) => {
            const key = dateKey(date);
            const inMonth = date.getMonth() === monthIndex;
            const isToday = key === today;
            const appointments = cellsByDate.get(key) ?? [];
            const visible = appointments.slice(0, 3);
            const overflow = appointments.length - visible.length;

            return (
              <div
                key={key}
                className={cn(cellClass, !inMonth && "bg-muted/40")}
              >
                <div
                  className={cn(
                    dayNumberClass,
                    isToday &&
                      "rounded-t-full rounded-b-sm bg-primary text-primary-foreground",
                    !isToday &&
                      (inMonth
                        ? "text-foreground"
                        : "text-muted-foreground/50"),
                  )}
                >
                  {date.getDate()}
                </div>
                <div className="space-y-1">
                  {visible.map((appointment) => (
                    <Link
                      key={appointment.id}
                      href={`/appointments/${appointment.id}`}
                      className={cn(
                        eventClass,
                        eventStatusClass[appointment.status],
                      )}
                      title={`${appointment.title} (${appointment.status})`}
                    >
                      {appointment.customerName ?? appointment.title}
                    </Link>
                  ))}
                  {overflow > 0 && (
                    <p className="px-1.5 font-nouveau text-xs italic text-muted-foreground">
                      +{overflow} more
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
