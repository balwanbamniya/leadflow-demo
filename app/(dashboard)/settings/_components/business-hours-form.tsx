"use client";

import { PlusIcon, XIcon } from "lucide-react";
import { useActionState, useState } from "react";
import { updateBusinessHours } from "@/actions/settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { FormState } from "@/lib/action-state";
import { WEEKDAYS } from "@/lib/settings-options";
import { cn } from "@/lib/utils";
import { useSaveFeedback } from "./use-save-feedback";

const initialState: FormState = {};

type Range = { opensAt: string; closesAt: string };
export type HoursRow = Range & { weekday: number };

const DEFAULT_RANGE: Range = { opensAt: "09:00", closesAt: "18:00" };
const MAX_RANGES_PER_DAY = 4;

const dayRowClass =
  "grid gap-3 py-3 border-b border-hairline last:border-0 sm:grid-cols-[9rem_1fr] sm:items-start";

/** Two time inputs that share the row's width, so ranges never overflow the card. */
const rangeRowClass =
  "grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-2";

/** Monday-first, the way people read a working week. */
const DISPLAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

/** Weekly opening hours; a day can hold several ranges (e.g. a lunch break). */
export function BusinessHoursForm({ hours }: { hours: HoursRow[] }) {
  const [days, setDays] = useState<Range[][]>(() =>
    WEEKDAYS.map((_, weekday) =>
      hours
        .filter((row) => row.weekday === weekday)
        .map(({ opensAt, closesAt }) => ({
          opensAt: opensAt.slice(0, 5),
          closesAt: closesAt.slice(0, 5),
        })),
    ),
  );
  const [state, formAction, isPending] = useActionState(
    updateBusinessHours,
    initialState,
  );
  useSaveFeedback(state, "Opening hours saved");

  const setDay = (weekday: number, ranges: Range[]) =>
    setDays((current) =>
      current.map((day, index) => (index === weekday ? ranges : day)),
    );

  const payload = days.flatMap((ranges, weekday) =>
    ranges.map((range) => ({ weekday, ...range })),
  );

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="hours" value={JSON.stringify(payload)} />
      <div>
        {DISPLAY_ORDER.map((weekday) => {
          const ranges = days[weekday];
          const isOpen = ranges.length > 0;
          return (
            <div key={weekday} className={dayRowClass}>
              <div className="flex items-center gap-3 sm:pt-2">
                <Switch
                  aria-label={`Open on ${WEEKDAYS[weekday]}`}
                  checked={isOpen}
                  onCheckedChange={(checked) =>
                    setDay(weekday, checked ? [DEFAULT_RANGE] : [])
                  }
                />
                <span
                  className={cn(
                    "text-sm font-medium",
                    !isOpen && "text-muted-foreground",
                  )}
                >
                  {WEEKDAYS[weekday]}
                </span>
              </div>

              {isOpen ? (
                <div className="space-y-2">
                  {ranges.map((range, index) => (
                    <div
                      // biome-ignore lint/suspicious/noArrayIndexKey: ranges have no identity beyond their position
                      key={index}
                      className={rangeRowClass}
                    >
                      <Input
                        type="time"
                        aria-label={`${WEEKDAYS[weekday]} opens`}
                        value={range.opensAt}
                        onChange={(event) =>
                          setDay(
                            weekday,
                            ranges.map((r, i) =>
                              i === index
                                ? { ...r, opensAt: event.target.value }
                                : r,
                            ),
                          )
                        }
                        className="min-w-0 tabular"
                      />
                      <span className="text-sm text-muted-foreground">to</span>
                      <Input
                        type="time"
                        aria-label={`${WEEKDAYS[weekday]} closes`}
                        value={range.closesAt}
                        onChange={(event) =>
                          setDay(
                            weekday,
                            ranges.map((r, i) =>
                              i === index
                                ? { ...r, closesAt: event.target.value }
                                : r,
                            ),
                          )
                        }
                        className="min-w-0 tabular"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Remove these hours"
                        onClick={() =>
                          setDay(
                            weekday,
                            ranges.filter((_, i) => i !== index),
                          )
                        }
                      >
                        <XIcon aria-hidden="true" />
                      </Button>
                    </div>
                  ))}
                  {ranges.length < MAX_RANGES_PER_DAY && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setDay(weekday, [
                          ...ranges,
                          {
                            opensAt: ranges.at(-1)?.closesAt ?? "09:00",
                            closesAt: "18:00",
                          },
                        ])
                      }
                    >
                      <PlusIcon aria-hidden="true" />
                      Add hours
                    </Button>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground sm:pt-2">Closed</p>
              )}
            </div>
          );
        })}
      </div>
      <Button type="submit" disabled={isPending}>
        {isPending ? "Saving…" : "Save hours"}
      </Button>
    </form>
  );
}
