import { asc, gt, inArray } from "drizzle-orm";
import { deleteTimeOff } from "@/actions/settings";
import { MutationForm } from "@/components/mutation-form";
import { RecordList, RecordRow } from "@/components/record-row";
import { SectionHeading } from "@/components/section-heading";
import { db } from "@/db";
import { timeOff, user } from "@/db/schema";
import { formatDate } from "@/lib/format";
import { businessDayKey, todayKey } from "@/lib/time";
import { TimeOffForm } from "./time-off-form";

/** Stored ranges end at the next midnight; show the last day actually off. */
function describeRange(startsAt: Date, endsAt: Date) {
  const first = businessDayKey(startsAt);
  const last = businessDayKey(new Date(endsAt.getTime() - 1));
  return first === last
    ? formatDate(first)
    : `${formatDate(first)} – ${formatDate(last)}`;
}

/** Upcoming closures and leave; past entries drop off the list. */
export async function TimeOffPanel() {
  const [entries, staff] = await Promise.all([
    db.query.timeOff.findMany({
      where: gt(timeOff.endsAt, new Date()),
      orderBy: asc(timeOff.startsAt),
      with: { staff: { columns: { name: true } } },
    }),
    db
      .select({ id: user.id, name: user.name })
      .from(user)
      .where(inArray(user.role, ["owner", "staff"]))
      .orderBy(user.name),
  ]);

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <SectionHeading>Upcoming</SectionHeading>
        <RecordList
          isEmpty={entries.length === 0}
          emptyText="Nothing scheduled — you're open as usual."
        >
          {entries.map((entry) => (
            <RecordRow
              key={entry.id}
              title={describeRange(entry.startsAt, entry.endsAt)}
              meta={[entry.staff?.name ?? "Whole business", entry.reason]
                .filter(Boolean)
                .join(" · ")}
              trailing={
                <MutationForm
                  action={deleteTimeOff.bind(null, entry.id)}
                  label="Remove"
                  successMessage="Time off removed"
                  variant="ghost"
                />
              }
            />
          ))}
        </RecordList>
      </div>
      <div className="space-y-4">
        <SectionHeading>Add time off</SectionHeading>
        <TimeOffForm staff={staff} today={todayKey()} />
      </div>
    </div>
  );
}
