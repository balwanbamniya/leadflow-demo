import { Heading, Text } from "@react-email/components";
import {
  type EmailBrand,
  EmailButton,
  EmailLayout,
} from "./_components/email-layout";

export function PaymentReceiptEmail({
  brand,
  customerName,
  invoiceNumber,
  amount,
  paidOn,
  method,
  reference,
  balance,
  receiptUrl,
}: {
  brand: EmailBrand;
  customerName: string;
  invoiceNumber: string;
  /** Already formatted in the invoice currency. */
  amount: string;
  paidOn: string;
  method: string;
  reference?: string | null;
  /** Formatted remaining balance; omitted when the invoice is settled. */
  balance?: string | null;
  receiptUrl: string;
}) {
  return (
    <EmailLayout brand={brand} preview={`Payment received — ${amount}`}>
      <Heading as="h2">Thank you — payment received</Heading>
      <Text>Hi {customerName},</Text>
      <Text>We've received your payment towards invoice {invoiceNumber}.</Text>
      <Text>
        <strong>Amount:</strong> {amount}
        <br />
        <strong>Paid on:</strong> {paidOn}
        <br />
        <strong>Method:</strong> {method}
        {reference ? (
          <>
            <br />
            <strong>Reference:</strong> {reference}
          </>
        ) : null}
        <br />
        <strong>{balance ? "Balance still due:" : "Invoice status:"}</strong>{" "}
        {balance ?? "Paid in full"}
      </Text>
      <EmailButton href={receiptUrl}>View receipt</EmailButton>
    </EmailLayout>
  );
}
