import { desc, eq } from "drizzle-orm";
import { CheckIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelBookingFromTracker } from "@/actions/public";
import { MutationForm } from "@/components/mutation-form";
import { PageHeader } from "@/components/page-header";
import { RecordList, RecordRow } from "@/components/record-row";
import { GenericStatusBadge } from "@/components/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { db } from "@/db";
import { appointments, leads, quotes } from "@/db/schema";
import { getBusinessSettings } from "@/lib/business";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { whatsappLink } from "@/lib/phone";
import {
  appointmentStatusLabels,
  appointmentStatusVariants,
  quoteStatusLabels,
  quoteStatusVariants,
} from "@/lib/status-maps";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Your request",
  robots: { index: false, follow: false },
};

const OPEN_BOOKING = ["pending", "scheduled", "confirmed"];

/** Which step of the journey the request has reached, for the progress rail. */
function journey(
  lead: { intent: string; status: string },
  latestBooking?: { status: string },
  hasQuote = false,
) {
  if (lead.intent === "booking") {
    const steps = ["Requested", "Confirmed", "Done"];
    const status = latestBooking?.status;
    const current =
      status === "completed"
        ? 2
        : status === "scheduled" || status === "confirmed"
          ? 1
          : 0;
    return { steps, current };
  }
  const steps = ["Received", "Reviewing", "Quote sent", "Accepted"];
  const current =
    lead.status === "won"
      ? 3
      : lead.status === "quote_sent" || hasQuote
        ? 2
        : lead.status === "contacted"
          ? 1
          : 0;
  return { steps, current };
}

export default async function RequestTrackerPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const [lead, business] = await Promise.all([
    db.query.leads.findFirst({
      where: eq(leads.publicToken, token),
      with: {
        appointments: { orderBy: desc(appointments.startTime) },
        quotes: {
          where: (table, { ne }) => ne(table.status, "draft"),
          orderBy: desc(quotes.createdAt),
          with: { invoice: true },
        },
      },
    }),
    getBusinessSettings(),
  ]);
  if (!lead) notFound();

  const latestBooking = lead.appointments[0];
  const { steps, current } = journey(
    lead,
    latestBooking,
    lead.quotes.length > 0,
  );
  const closed =
    lead.status === "lost" ||
    (lead.intent === "booking" && latestBooking?.status === "cancelled");
  const cutoff = Date.now() + business.minNoticeHours * 3_600_000;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8 px-4 py-12 sm:px-8">
      <PageHeader
        eyebrow={`Request from ${formatDate(lead.createdAt)}`}
        title={lead.serviceRequested ?? "Your request"}
        description={`Hi ${lead.name} — this page updates as we work on your request. Bookmark it, or use the link in your email.`}
      />

      {closed ? (
        <p className="rounded-md bg-muted px-4 py-3 text-sm text-muted-foreground">
          This request is closed. Need something else?{" "}
          <Link href="/site/book" className="text-link hover:underline">
            Book again
          </Link>{" "}
          or{" "}
          <Link href="/site/quote" className="text-link hover:underline">
            send a new request
          </Link>
          .
        </p>
      ) : (
        <ol
          className={cn(
            "grid gap-2",
            steps.length === 3 ? "grid-cols-3" : "grid-cols-4",
          )}
        >
          {steps.map((label, index) => (
            <li key={label} className="space-y-2">
              <span
                className={cn(
                  "block h-1 rounded-full",
                  index <= current ? "bg-primary" : "bg-border",
                )}
              />
              <span
                className={cn(
                  "flex items-center gap-1 text-xs font-medium",
                  index <= current
                    ? "text-foreground"
                    : "text-muted-foreground",
                )}
              >
                {index < current && (
                  <CheckIcon className="size-3" aria-hidden="true" />
                )}
                {label}
              </span>
            </li>
          ))}
        </ol>
      )}

      {lead.appointments.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Bookings</CardTitle>
          </CardHeader>
          <CardContent>
            <RecordList isEmpty={false} emptyText="">
              {lead.appointments.map((appointment) => (
                <RecordRow
                  key={appointment.id}
                  title={formatDateTime(appointment.startTime)}
                  meta={appointment.serviceType}
                  trailing={
                    <div className="flex items-center gap-2">
                      <GenericStatusBadge
                        status={appointment.status}
                        labels={appointmentStatusLabels}
                        variants={appointmentStatusVariants}
                      />
                      {OPEN_BOOKING.includes(appointment.status) &&
                        appointment.startTime.getTime() > cutoff && (
                          <MutationForm
                            action={cancelBookingFromTracker.bind(
                              null,
                              token,
                              appointment.id,
                            )}
                            label="Cancel"
                            successMessage="Booking cancelled"
                            variant="ghost"
                          />
                        )}
                    </div>
                  }
                />
              ))}
            </RecordList>
          </CardContent>
        </Card>
      )}

      {lead.quotes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Quotes & invoices</CardTitle>
          </CardHeader>
          <CardContent>
            <RecordList isEmpty={false} emptyText="">
              {lead.quotes.map((quote) => (
                <RecordRow
                  key={quote.id}
                  href={`/site/q/${quote.publicToken}`}
                  title={`Quote ${quote.quoteNumber} · ${formatMoney(quote.total, business.currency)}`}
                  meta={
                    quote.invoice && quote.invoice.status !== "draft" ? (
                      <Link
                        href={`/site/i/${quote.invoice.publicToken}`}
                        className="text-link hover:underline"
                      >
                        Invoice {quote.invoice.invoiceNumber} — view and pay
                      </Link>
                    ) : quote.validUntil ? (
                      `Valid until ${formatDate(quote.validUntil)}`
                    ) : undefined
                  }
                  trailing={
                    <GenericStatusBadge
                      status={quote.status}
                      labels={quoteStatusLabels}
                      variants={quoteStatusVariants}
                    />
                  }
                />
              ))}
            </RecordList>
          </CardContent>
        </Card>
      )}

      <Card variant="arched">
        <CardContent className="space-y-2 text-sm">
          <p className="font-medium">Questions?</p>
          <p className="text-muted-foreground">
            {business.whatsappNumber && (
              <>
                <a
                  href={whatsappLink(
                    business.whatsappNumber,
                    `Hi, about my request (${lead.serviceRequested ?? "enquiry"})`,
                  )}
                  className="text-link hover:underline"
                >
                  WhatsApp us
                </a>
                {" · "}
              </>
            )}
            {business.phone && (
              <>
                <a
                  href={`tel:${business.phone}`}
                  className="text-link hover:underline"
                >
                  {business.phone}
                </a>
                {" · "}
              </>
            )}
            <Link
              href={
                lead.email
                  ? `/signup?email=${encodeURIComponent(lead.email)}`
                  : "/signup"
              }
              className="text-link hover:underline"
            >
              Create an account
            </Link>{" "}
            to see all your bookings in one place.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
