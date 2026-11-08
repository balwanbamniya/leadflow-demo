import { and, eq, gte, inArray, sql } from "drizzle-orm";
import Link from "next/link";
import { resendVerificationEmail } from "@/actions/customer-portal";
import { MutationForm } from "@/components/mutation-form";
import { LilyStem } from "@/components/ornament/botanical";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { db } from "@/db";
import { appointments, invoices, leads, payments } from "@/db/schema";
import { getBusinessSettings } from "@/lib/business";
import { getPortalCustomer } from "@/lib/customer-profile";
import { formatMoney } from "@/lib/format";

const tileLinkClass =
  "block rounded-lg transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export default async function CustomerPortalPage() {
  const { user, customer } = await getPortalCustomer();
  const { currency } = await getBusinessSettings();

  if (!customer) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Client portal"
          title={`Welcome, ${user.name}`}
          description={`We already have bookings on file for ${user.email}. Verify your email address to connect them to this account — the link is in your inbox.`}
        />
        <MutationForm
          action={resendVerificationEmail}
          label="Resend verification email"
          successMessage="Verification email sent — check your inbox"
          size="default"
        />
      </div>
    );
  }

  const [
    [{ count: pendingRequests }],
    [{ count: upcomingAppointments }],
    [{ count: outstandingCount, total: outstandingTotal }],
  ] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(leads)
      .where(
        and(
          eq(leads.customerId, customer.id),
          inArray(leads.status, ["new", "contacted", "quote_sent"]),
        ),
      ),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(appointments)
      .where(
        and(
          eq(appointments.customerId, customer.id),
          gte(appointments.startTime, new Date()),
          inArray(appointments.status, ["pending", "scheduled", "confirmed"]),
        ),
      ),
    db
      .select({
        count: sql<number>`count(*)::int`,
        // Balance due: invoice totals less what has already been captured.
        // Select-list SQL renders columns unqualified, so the outer row is named explicitly.
        total: sql<string>`coalesce(sum(${invoices.total} - (
          select coalesce(sum(${payments.amount}), 0) from ${payments}
          where ${payments.invoiceId} = "invoices"."id" and ${payments.status} = 'captured'
        )), 0)`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.customerId, customer.id),
          inArray(invoices.status, ["sent", "overdue"]),
        ),
      ),
  ]);

  return (
    <div className="space-y-10">
      <div className="grid-swiss items-end">
        <PageHeader
          className="col-span-12 lg:col-span-9"
          eyebrow="Client portal"
          title={`Welcome, ${user.name}`}
          description="Track your requests, appointments and invoices in one place."
        />
        <div className="col-span-3 hidden h-40 justify-self-end overflow-hidden rounded-t-full rounded-b-sm bg-accent px-6 ring-1 ring-border/70 lg:block">
          <LilyStem className="mt-6 h-36 w-auto" />
        </div>
      </div>

      <div className="grid items-end gap-4 sm:grid-cols-3">
        <Link href="/customer-portal/requests" className={tileLinkClass}>
          <StatCard
            index={1}
            label="Pending requests"
            value={pendingRequests}
          />
        </Link>
        <Link href="/customer-portal/appointments" className={tileLinkClass}>
          <StatCard
            index={2}
            label="Upcoming appointments"
            value={upcomingAppointments}
          />
        </Link>
        <Link href="/customer-portal/invoices" className={tileLinkClass}>
          <StatCard
            index={3}
            arched
            label="Outstanding invoices"
            value={outstandingCount}
            hint={`${formatMoney(outstandingTotal, currency)} due`}
          />
        </Link>
      </div>
    </div>
  );
}
