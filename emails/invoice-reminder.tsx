import { Heading, Text } from "@react-email/components";
import {
  type EmailBrand,
  EmailButton,
  EmailLayout,
} from "./_components/email-layout";

export type ReminderKind = "upcoming" | "due" | "overdue" | "manual";

const headings: Record<ReminderKind, string> = {
  upcoming: "Friendly reminder: invoice due soon",
  due: "Your invoice is due today",
  overdue: "Your invoice is overdue",
  manual: "A reminder about your invoice",
};

export function InvoiceReminderEmail({
  brand,
  kind,
  customerName,
  invoiceNumber,
  balance,
  dueDate,
  invoiceUrl,
}: {
  brand: EmailBrand;
  kind: ReminderKind;
  customerName: string;
  invoiceNumber: string;
  /** Formatted amount still owed. */
  balance: string;
  dueDate: string | null;
  invoiceUrl: string;
}) {
  return (
    <EmailLayout brand={brand} preview={headings[kind]}>
      <Heading as="h2">{headings[kind]}</Heading>
      <Text>Hi {customerName},</Text>
      <Text>
        {kind === "overdue"
          ? `Invoice ${invoiceNumber} is past its due date${dueDate ? ` (${dueDate})` : ""}.`
          : `This is a reminder about invoice ${invoiceNumber}${dueDate ? `, due ${dueDate}` : ""}.`}
      </Text>
      <Text>
        <strong>Amount due:</strong> {balance}
      </Text>
      <EmailButton href={invoiceUrl}>View and pay invoice</EmailButton>
      <Text style={{ color: "#71717a", fontSize: "12px" }}>
        Already paid? Thank you — please ignore this email, it can take a little
        while to show.
      </Text>
    </EmailLayout>
  );
}
