import Link from "next/link";
import { DetailList } from "@/components/detail-list";
import { LeadStatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardEyebrow,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { conversationChannelLabels } from "@/lib/status-maps";
import {
  ConversationAssign,
  ConversationStatusSelect,
} from "./conversation-controls";

type PanelConversation = {
  id: string;
  channel: string;
  externalKey: string;
  contactName: string | null;
  status: string;
  assignedTo: string | null;
  optedOutAt: Date | null;
  customer: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
  } | null;
  lead: { id: string; name: string; status: string } | null;
};

/** Who this is, where they sit in the CRM, and what to do next. */
export function ConversationPanel({
  conversation,
  team,
  canReassign,
  viewerId,
}: {
  conversation: PanelConversation;
  team: { id: string; name: string }[];
  canReassign: boolean;
  viewerId: string;
}) {
  const { customer, lead } = conversation;
  return (
    <div className="space-y-4">
      <Card size="sm">
        <CardHeader>
          <CardEyebrow>
            {conversationChannelLabels[conversation.channel]}
          </CardEyebrow>
          <CardTitle className="break-words">
            {conversation.contactName || conversation.externalKey}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <DetailList
            className="sm:grid-cols-1"
            items={[
              ...(conversation.channel !== "portal"
                ? [
                    {
                      label:
                        conversation.channel === "whatsapp"
                          ? "Number"
                          : "Email",
                      value: (
                        <span className="font-mono text-xs break-all">
                          {conversation.externalKey}
                        </span>
                      ),
                    },
                  ]
                : []),
              {
                label: "In the CRM",
                value: customer ? (
                  <Link
                    href={`/customers/${customer.id}`}
                    className="text-link hover:underline"
                  >
                    Customer · {customer.name}
                  </Link>
                ) : lead ? (
                  <span className="inline-flex flex-wrap items-center gap-2">
                    <Link
                      href={`/leads/${lead.id}`}
                      className="text-link hover:underline"
                    >
                      Lead · {lead.name}
                    </Link>
                    <LeadStatusBadge status={lead.status} />
                  </span>
                ) : (
                  "Not linked"
                ),
              },
            ]}
          />
          {conversation.optedOutAt && (
            <p className="text-xs text-warning">
              Opted out of WhatsApp messages (sent STOP).
            </p>
          )}
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardEyebrow>Workflow</CardEyebrow>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <p className="eyebrow text-muted-foreground">Status</p>
            <ConversationStatusSelect
              conversationId={conversation.id}
              status={conversation.status}
            />
          </div>
          <div className="space-y-1.5">
            <p className="eyebrow text-muted-foreground">Assigned to</p>
            <ConversationAssign
              conversationId={conversation.id}
              assignedTo={conversation.assignedTo}
              team={team}
              canReassign={canReassign}
              viewerId={viewerId}
            />
          </div>
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardEyebrow>Next steps</CardEyebrow>
        </CardHeader>
        <CardContent className="grid gap-2">
          {lead && !customer && (
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link href={`/leads/${lead.id}`} />}
            >
              Open lead to convert
            </Button>
          )}
          {customer && (
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link href={`/quotes/new?customerId=${customer.id}`} />}
            >
              Create a quote
            </Button>
          )}
          {customer && (
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link href={`/customers/${customer.id}`} />}
            >
              Bookings, quotes &amp; invoices
            </Button>
          )}
          <p className="text-xs text-muted-foreground">
            Use “Canned reply” or “+ Booking link” below to send the booking
            page.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
