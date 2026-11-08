import { and, eq } from "drizzle-orm";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { db } from "@/db";
import { messages } from "@/db/schema";
import { getPortalCustomer } from "@/lib/customer-profile";
import { businessTimeZone } from "@/lib/time";
import { cn } from "@/lib/utils";
import { PortalMessageForm } from "../_components/portal-message-form";

const dateTimeFormat = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: businessTimeZone,
});

const bubbleClass = "max-w-[85%] px-4 py-3 text-sm rounded-md";
const bubbleMine = "rounded-tr-none bg-accent";
const bubbleTheirs = "rounded-tl-none bg-muted";

export default async function CustomerMessagesPage() {
  const { customer } = await getPortalCustomer();

  const thread = customer
    ? await db
        .select()
        .from(messages)
        .where(
          and(
            eq(messages.customerId, customer.id),
            eq(messages.channel, "portal"),
          ),
        )
        .orderBy(messages.createdAt)
    : [];

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Client portal"
        title="Messages"
        description="Write to us here — we usually reply within a working day."
      />

      <Card className="mx-auto max-w-3xl">
        <CardContent className="space-y-6">
          <ol className="space-y-4">
            {thread.map((message) => {
              const mine = message.direction === "inbound";
              return (
                <li
                  key={message.id}
                  className={cn("flex", mine ? "justify-end" : "justify-start")}
                >
                  <div
                    className={cn(
                      bubbleClass,
                      mine ? bubbleMine : bubbleTheirs,
                    )}
                  >
                    <p className="eyebrow text-muted-foreground">
                      {mine ? "You" : "Business"} ·{" "}
                      <span className="tabular normal-case tracking-normal">
                        {dateTimeFormat.format(message.createdAt)}
                      </span>
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-foreground">
                      {message.body}
                    </p>
                  </div>
                </li>
              );
            })}
            {thread.length === 0 && (
              <li className="py-6 text-center font-nouveau text-sm italic text-muted-foreground">
                No messages yet.
              </li>
            )}
          </ol>
          {customer && (
            <div className="pt-4 border-t border-hairline">
              <PortalMessageForm />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
