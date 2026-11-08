import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { RecordList, RecordRow } from "@/components/record-row";
import { LeadStatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { leads } from "@/db/schema";
import { getPortalCustomer } from "@/lib/customer-profile";
import { formatDate } from "@/lib/format";

export default async function CustomerRequestsPage() {
  const { customer } = await getPortalCustomer();

  const requests = customer
    ? await db
        .select()
        .from(leads)
        .where(eq(leads.customerId, customer.id))
        .orderBy(desc(leads.createdAt))
    : [];

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Client portal"
        title="My requests"
        description="Enquiries you've sent us and where each one stands."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link href="/customer-portal/book" />}
            >
              Book a time
            </Button>
            <Button
              nativeButton={false}
              render={<Link href="/customer-portal/request" />}
            >
              New request
            </Button>
          </div>
        }
      />
      <RecordList
        isEmpty={requests.length === 0}
        emptyText="No requests yet — use “New request” to ask for a quote."
      >
        {requests.map((request) => (
          <RecordRow
            key={request.id}
            href={`/site/request/${request.publicToken}`}
            title={request.serviceRequested ?? "General enquiry"}
            meta={formatDate(request.createdAt)}
            trailing={<LeadStatusBadge status={request.status} />}
          />
        ))}
      </RecordList>
    </div>
  );
}
