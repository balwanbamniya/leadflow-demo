import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { type conversations, invoices, quotes } from "@/db/schema";
import { appUrl, getBusinessSettings } from "@/lib/business";
import type { TemplateVariables } from "@/lib/channels/parse";

type Conversation = typeof conversations.$inferSelect;

/** Values for {{name}}, {{business_name}}, {{booking_link}}, {{quote_link}} and {{pay_link}} in this thread. */
export async function variablesFor(
  conversation: Conversation,
): Promise<TemplateVariables> {
  const settings = await getBusinessSettings();
  const firstName = conversation.contactName?.trim().split(/\s+/)[0];
  const variables: TemplateVariables = {
    name: firstName || "there",
    business_name: settings.name,
    booking_link: appUrl(`/site/book?ref=${conversation.channel}`),
  };

  const owner = conversation.customerId
    ? eq(quotes.customerId, conversation.customerId)
    : conversation.leadId
      ? eq(quotes.leadId, conversation.leadId)
      : null;
  if (owner) {
    const quote = await db.query.quotes.findFirst({
      where: and(owner, inArray(quotes.status, ["sent", "accepted"])),
      orderBy: desc(quotes.createdAt),
      columns: { publicToken: true },
    });
    if (quote) variables.quote_link = appUrl(`/site/q/${quote.publicToken}`);
  }
  if (conversation.customerId) {
    const invoice = await db.query.invoices.findFirst({
      where: and(
        eq(invoices.customerId, conversation.customerId),
        inArray(invoices.status, ["sent", "overdue"]),
      ),
      orderBy: desc(invoices.createdAt),
      columns: { publicToken: true },
    });
    if (invoice) variables.pay_link = appUrl(`/site/i/${invoice.publicToken}`);
  }
  return variables;
}
