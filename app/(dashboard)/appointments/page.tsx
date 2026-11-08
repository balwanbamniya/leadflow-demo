import { and, asc, eq, gte, inArray, isNull, lt } from "drizzle-orm";
import {
  CalendarDaysIcon,
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  InboxIcon,
  ListIcon,
} from "lucide-react";
import Link from "next/link";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { RecordList, RecordRow } from "@/components/record-row";
import { SegmentedNav } from "@/components/segmented-nav";
import { GenericStatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { db } from "@/db";
import { appointments, customers, user } from "@/db/schema";
import { getActiveServices, getBusinessHours } from "@/lib/business";
import { gridHours } from "@/lib/calendar-layout";
import { requireStaff } from "@/lib/dal";
import { formatDateTime, formatTime } from "@/lib/format";
import { appointmentScope, scoped } from "@/lib/permissions";
import { getCustomerOptions } from "@/lib/queries/customer-options";
import {
  countSelect,
  dayParam,
  enumParam,
  paginate,
  parsePageParam,
} from "@/lib/queries/pagination";
import {
  appointmentStatusLabels,
  appointmentStatusVariants,
} from "@/lib/status-maps";
import {
  addDaysToKey,
  businessDayKey,
  businessDayRange,
  businessMonthKey,
  isDayKey,
  isMonthKey,
  shiftMonthKey,
  startOfBusinessDay,
  toBusinessInputValue,
  todayKey,
} from "@/lib/time";
import { BookingRequestActions } from "./_components/booking-request-actions";
import {
  type CalendarAppointment,
  MonthCalendar,
} from "./_components/month-calendar";
import { NewAppointmentDialog } from "./_components/new-appointment-dialog";
import { TimeGridCalendar } from "./_components/time-grid-calendar";

const PAGE_SIZE_OPTIONS = [10, 25, 50];

type AppointmentRow = {
  id: string;
  title: string;
  status: (typeof appointments.status.enumValues)[number];
  serviceType: string;
  startTime: Date;
  customerName: string | null;
};

const monthNameFormat = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  timeZone: "UTC",
});
const longDayFormat = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const shortDayFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

export default async function AppointmentsPage({
  searchParams,
}: {
  searchParams: Promise<{
    view?: string;
    month?: string;
    range?: string;
    date?: string;
    page?: string;
    pageSize?: string;
    status?: string;
    from?: string;
    to?: string;
  }>;
}) {
  const viewer = await requireStaff();
  const params = await searchParams;
  const view =
    params.view === "list" || params.view === "requests"
      ? params.view
      : "calendar";

  const [customerRows, staffRows, serviceRows, requests] = await Promise.all([
    getCustomerOptions(viewer),
    db
      .select({ id: user.id, name: user.name })
      .from(user)
      .where(
        and(inArray(user.role, ["owner", "staff"]), isNull(user.deactivatedAt)),
      ),
    getActiveServices(),
    db.query.appointments.findMany({
      where: scoped(
        appointmentScope(viewer),
        eq(appointments.status, "pending"),
      ),
      orderBy: asc(appointments.startTime),
      with: {
        customer: {
          columns: { id: true, name: true, email: true, phone: true },
        },
        lead: { columns: { id: true, preferredContact: true } },
      },
    }),
  ]);

  const header = (
    <PageHeader
      eyebrow="§ VI — Calendar"
      title="Appointments"
      description="Bookings by month, week or day, or as a filterable list."
      actions={
        <>
          <SegmentedNav
            label="Appointments view"
            items={[
              {
                label: "Calendar",
                icon: CalendarDaysIcon,
                href: {
                  pathname: "/appointments",
                  query: { view: "calendar" },
                },
                active: view === "calendar",
              },
              {
                label: "List",
                icon: ListIcon,
                href: { pathname: "/appointments", query: { view: "list" } },
                active: view === "list",
              },
              {
                label: requests.length
                  ? `Requests (${requests.length})`
                  : "Requests",
                icon: InboxIcon,
                href: {
                  pathname: "/appointments",
                  query: { view: "requests" },
                },
                active: view === "requests",
              },
            ]}
          />
          <NewAppointmentDialog
            customers={customerRows}
            staff={staffRows}
            services={serviceRows.map(({ id, name, durationMinutes }) => ({
              id,
              name,
              durationMinutes,
            }))}
          />
        </>
      }
    />
  );

  if (view === "requests") {
    return (
      <div className="space-y-8">
        {header}
        <Card>
          <CardContent>
            <RecordList
              isEmpty={requests.length === 0}
              emptyText="No booking requests waiting. New online bookings appear here until someone confirms them."
            >
              {requests.map((request) => (
                <RecordRow
                  key={request.id}
                  href={`/appointments/${request.id}`}
                  title={`${formatDateTime(request.startTime)} · ${request.customer?.name ?? "Customer"}`}
                  meta={[
                    request.serviceType,
                    request.customer?.phone ?? request.customer?.email,
                    request.lead?.preferredContact
                      ? `prefers ${request.lead.preferredContact}`
                      : null,
                    request.description ? `“${request.description}”` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  trailing={
                    <BookingRequestActions
                      appointmentId={request.id}
                      requestedLabel={formatDateTime(request.startTime)}
                      staff={staffRows}
                      currentUserId={viewer.id}
                    />
                  }
                />
              ))}
            </RecordList>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (view === "calendar") {
    const range =
      params.range === "week" || params.range === "day"
        ? params.range
        : "month";
    const today = todayKey();
    const rangeNav = (
      <SegmentedNav
        label="Calendar range"
        items={(["month", "week", "day"] as const).map((key) => ({
          label: key[0].toUpperCase() + key.slice(1),
          href: {
            pathname: "/appointments",
            query: { view: "calendar", range: key, date: params.date },
          },
          active: range === key,
        }))}
      />
    );
    const navButtons = (
      previous: Record<string, string>,
      current: Record<string, string>,
      next: Record<string, string>,
      unit: string,
    ) => (
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          aria-label={`Previous ${unit}`}
          nativeButton={false}
          render={
            <Link href={{ pathname: "/appointments", query: previous }} />
          }
        >
          <ChevronLeftIcon aria-hidden="true" />
        </Button>
        <Button
          variant="outline"
          nativeButton={false}
          render={
            <Link href={{ pathname: "/appointments", query: current }}>
              Today
            </Link>
          }
        />
        <Button
          variant="outline"
          size="icon"
          aria-label={`Next ${unit}`}
          nativeButton={false}
          render={<Link href={{ pathname: "/appointments", query: next }} />}
        >
          <ChevronRightIcon aria-hidden="true" />
        </Button>
      </div>
    );

    if (range !== "month") {
      const anchor = isDayKey(params.date) ? params.date : today;
      // Weeks start on Sunday, like the month grid.
      const weekday = new Date(`${anchor}T12:00:00Z`).getUTCDay();
      const first = range === "week" ? addDaysToKey(anchor, -weekday) : anchor;
      const days = Array.from({ length: range === "week" ? 7 : 1 }, (_, i) =>
        addDaysToKey(first, i),
      );
      const windowStart = startOfBusinessDay(days[0]) as Date;
      const windowEnd = startOfBusinessDay(
        addDaysToKey(days[days.length - 1], 1),
      ) as Date;
      const step = range === "week" ? 7 : 1;

      const [rows, hours] = await Promise.all([
        db
          .select({
            id: appointments.id,
            title: appointments.title,
            status: appointments.status,
            startTime: appointments.startTime,
            endTime: appointments.endTime,
            customerName: customers.name,
            staffName: user.name,
          })
          .from(appointments)
          .leftJoin(customers, eq(appointments.customerId, customers.id))
          .leftJoin(user, eq(appointments.staffId, user.id))
          .where(
            scoped(
              appointmentScope(viewer),
              gte(appointments.startTime, windowStart),
              lt(appointments.startTime, windowEnd),
            ),
          )
          .orderBy(appointments.startTime),
        getBusinessHours(),
      ]);
      const events = rows.map((row) => ({
        id: row.id,
        title: row.title,
        status: row.status,
        customerName: row.customerName,
        staffName: row.staffName,
        start: toBusinessInputValue(row.startTime),
        end: toBusinessInputValue(row.endTime),
        timeLabel: `${formatTime(row.startTime)}–${formatTime(row.endTime)}`,
      }));
      const shownWeekdays = new Set(
        days.map((day) => new Date(`${day}T12:00:00Z`).getUTCDay()),
      );
      const heading =
        range === "day"
          ? longDayFormat.format(new Date(`${anchor}T12:00:00Z`))
          : `${shortDayFormat.format(new Date(`${days[0]}T12:00:00Z`))} – ${shortDayFormat.format(new Date(`${days[6]}T12:00:00Z`))}`;
      const query = (date: string) => ({ view: "calendar", range, date });

      return (
        <div className="space-y-8">
          {header}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-3xl font-extrabold tracking-tight">
              {heading}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {rangeNav}
              {navButtons(
                query(addDaysToKey(first, -step)),
                query(today),
                query(addDaysToKey(first, step)),
                range,
              )}
            </div>
          </div>
          {rows.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nothing booked {range === "day" ? "this day" : "this week"}.
            </p>
          )}
          <TimeGridCalendar
            days={days}
            events={events}
            hours={gridHours(
              hours.filter((entry) => shownWeekdays.has(entry.weekday)),
              events,
            )}
          />
        </div>
      );
    }

    const currentMonth = businessMonthKey(new Date());
    const month = isMonthKey(params.month) ? params.month : currentMonth;
    const [year, monthNumber] = month.split("-").map(Number);
    // Month boundaries are business-timezone midnights, not the server's.
    const monthStart = startOfBusinessDay(`${month}-01`) as Date;
    const monthEndExclusive = startOfBusinessDay(
      `${shiftMonthKey(month, 1)}-01`,
    ) as Date;

    const rows = await db
      .select({
        id: appointments.id,
        title: appointments.title,
        status: appointments.status,
        startTime: appointments.startTime,
        customerName: customers.name,
      })
      .from(appointments)
      .leftJoin(customers, eq(appointments.customerId, customers.id))
      .where(
        scoped(
          appointmentScope(viewer),
          gte(appointments.startTime, monthStart),
          lt(appointments.startTime, monthEndExclusive),
        ),
      )
      .orderBy(appointments.startTime);

    const cellsByDate = new Map<string, CalendarAppointment[]>();
    for (const row of rows) {
      const key = businessDayKey(row.startTime);
      const existing = cellsByDate.get(key) ?? [];
      existing.push(row);
      cellsByDate.set(key, existing);
    }

    const monthName = monthNameFormat.format(
      new Date(Date.UTC(year, monthNumber - 1, 1)),
    );
    const monthQuery = (key: string) => ({ view: "calendar", month: key });

    return (
      <div className="space-y-8">
        {header}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-display text-3xl font-extrabold tracking-tight">
            {monthName}{" "}
            <span className="font-nouveau font-normal italic text-info">
              {year}
            </span>
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {rangeNav}
            {navButtons(
              monthQuery(shiftMonthKey(month, -1)),
              monthQuery(currentMonth),
              monthQuery(shiftMonthKey(month, 1)),
              "month",
            )}
          </div>
        </div>
        <MonthCalendar month={month} cellsByDate={cellsByDate} />
      </div>
    );
  }

  const status = enumParam(params.status, appointments.status.enumValues);
  const from = dayParam(params.from);
  const to = dayParam(params.to);
  const page = parsePageParam(params.page);
  const pageSize = PAGE_SIZE_OPTIONS.includes(Number(params.pageSize))
    ? Number(params.pageSize)
    : PAGE_SIZE_OPTIONS[0];

  const conditions = [
    appointmentScope(viewer),
    status
      ? eq(
          appointments.status,
          status as (typeof appointments.status.enumValues)[number],
        )
      : undefined,
    from
      ? gte(appointments.startTime, startOfBusinessDay(from) as Date)
      : undefined,
    to
      ? lt(appointments.startTime, businessDayRange(to)?.end as Date)
      : undefined,
  ].filter(Boolean);
  const where = conditions.length ? and(...conditions) : undefined;

  const result = await paginate<AppointmentRow>(
    db.select(countSelect).from(appointments).where(where),
    db
      .select({
        id: appointments.id,
        title: appointments.title,
        status: appointments.status,
        serviceType: appointments.serviceType,
        startTime: appointments.startTime,
        customerName: customers.name,
      })
      .from(appointments)
      .leftJoin(customers, eq(appointments.customerId, customers.id))
      .where(where)
      .orderBy(appointments.startTime)
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    { page, pageSize },
  );

  const columns: DataTableColumn<AppointmentRow>[] = [
    {
      id: "startTime",
      header: "Date/Time",
      priority: "primary",
      cell: (appointment) => (
        <Link
          href={`/appointments/${appointment.id}`}
          className="font-medium tabular text-foreground hover:text-link"
        >
          {formatDateTime(appointment.startTime)}
        </Link>
      ),
    },
    {
      id: "customer",
      header: "Customer",
      cell: (appointment) => (
        <span className="text-muted-foreground">
          {appointment.customerName ?? "—"}
        </span>
      ),
    },
    {
      id: "service",
      header: "Service",
      cell: (appointment) => (
        <span className="text-muted-foreground">{appointment.serviceType}</span>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (appointment) => (
        <GenericStatusBadge
          status={appointment.status}
          labels={appointmentStatusLabels}
          variants={appointmentStatusVariants}
        />
      ),
    },
  ];

  return (
    <div className="space-y-8">
      {header}
      <DataTable
        columns={columns}
        rows={result.rows}
        rowKey={(appointment) => appointment.id}
        pagination={result}
        basePath="/appointments"
        searchParams={{ ...params, view: "list" }}
        toolbar={
          <DataTableToolbar
            filters={[
              {
                key: "status",
                label: "Status",
                options: [
                  { label: "All", value: "" },
                  { label: "Pending", value: "pending" },
                  { label: "Scheduled", value: "scheduled" },
                  { label: "Confirmed", value: "confirmed" },
                  { label: "Completed", value: "completed" },
                  { label: "Cancelled", value: "cancelled" },
                  { label: "No-show", value: "no_show" },
                ],
              },
            ]}
            dateRange={{ fromKey: "from", toKey: "to" }}
            pageSizeOptions={PAGE_SIZE_OPTIONS}
          />
        }
        emptyState={
          <EmptyState
            icon={CalendarIcon}
            title="No appointments found"
            description={
              status || from || to
                ? "Try different filters."
                : "Appointments will appear here once scheduled."
            }
          />
        }
      />
    </div>
  );
}
