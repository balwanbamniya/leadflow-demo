/**
 * Pure layout for the week/day time grid: where each booking sits (minutes
 * from the top of the grid) and which lane it takes when bookings overlap.
 */

export type GridEvent = {
  id: string;
  /** "YYYY-MM-DDTHH:mm" wall-clock times in the business timezone. */
  start: string;
  end: string;
};

export type PlacedEvent<T extends GridEvent> = T & {
  day: string;
  top: number;
  height: number;
  lane: number;
  lanes: number;
};

const minutesOf = (value: string) =>
  Number(value.slice(11, 13)) * 60 + Number(value.slice(14, 16));

/** Hours shown: opening hours, widened to fit any booking outside them. */
export function gridHours(
  openingRanges: { opensAt: string; closesAt: string }[],
  events: GridEvent[],
  fallback: [number, number] = [8, 20],
): [number, number] {
  let first = openingRanges.length
    ? Math.min(
        ...openingRanges.map((range) => Number(range.opensAt.slice(0, 2))),
      )
    : fallback[0];
  let last = openingRanges.length
    ? Math.max(
        ...openingRanges.map((range) =>
          Math.ceil(minutesOf(`0000-00-00T${range.closesAt.slice(0, 5)}`) / 60),
        ),
      )
    : fallback[1];
  for (const event of events) {
    first = Math.min(first, Math.floor(minutesOf(event.start) / 60));
    const endMinutes =
      event.end.slice(0, 10) > event.start.slice(0, 10)
        ? 24 * 60
        : minutesOf(event.end);
    last = Math.max(last, Math.ceil(endMinutes / 60));
  }
  return [Math.max(0, first), Math.min(24, Math.max(last, first + 1))];
}

/**
 * Places events on their day columns. Overlapping events share the column
 * in lanes (greedy, per cluster of overlaps) so nothing hides behind another.
 */
export function placeEvents<T extends GridEvent>(
  events: T[],
  startHour: number,
  endHour: number,
): PlacedEvent<T>[] {
  const byDay = new Map<string, T[]>();
  for (const event of events) {
    const day = event.start.slice(0, 10);
    byDay.set(day, [...(byDay.get(day) ?? []), event]);
  }

  const placed: PlacedEvent<T>[] = [];
  for (const [day, dayEvents] of byDay) {
    const sorted = [...dayEvents].sort((a, b) =>
      a.start.localeCompare(b.start),
    );
    let cluster: {
      event: T;
      lane: number;
      startMin: number;
      endMin: number;
    }[] = [];
    let clusterEnd = -1;
    const flush = () => {
      const lanes = Math.max(1, ...cluster.map((item) => item.lane + 1));
      for (const item of cluster) {
        const top = Math.max(item.startMin, startHour * 60) - startHour * 60;
        const bottom = Math.min(item.endMin, endHour * 60) - startHour * 60;
        placed.push({
          ...item.event,
          day,
          top,
          height: Math.max(bottom - top, 20),
          lane: item.lane,
          lanes,
        });
      }
      cluster = [];
    };

    for (const event of sorted) {
      const startMin = minutesOf(event.start);
      const endMin =
        event.end.slice(0, 10) > day
          ? 24 * 60
          : Math.max(minutesOf(event.end), startMin + 15);
      if (cluster.length && startMin >= clusterEnd) flush();
      const busy = new Set(
        cluster
          .filter((item) => item.endMin > startMin)
          .map((item) => item.lane),
      );
      let lane = 0;
      while (busy.has(lane)) lane += 1;
      cluster.push({ event, lane, startMin, endMin });
      clusterEnd = Math.max(clusterEnd, endMin);
    }
    if (cluster.length) flush();
  }
  return placed;
}
