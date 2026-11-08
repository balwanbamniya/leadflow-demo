import { Heading, Text } from "@react-email/components";
import {
  type EmailBrand,
  EmailButton,
  EmailLayout,
} from "./_components/email-layout";

export function InvoiceSentEmail({
  brand,
  customerName,
  invoiceNumber,
  total,
  dueDate,
  invoiceUrl,
}: {
  brand: EmailBrand;
  customerName: string;
  invoiceNumber: string;
  /** Already formatted in the business currency. */
  total: string;
  /** Already formatted, e.g. "07 Mar 2026". */
  dueDate: string | null;
  /** The public invoice page, where they can view and pay without signing in. */
  invoiceUrl: string;
}) {
  return (
    <EmailLayout
      brand={brand}
      preview={`Invoice ${invoiceNumber} from ${brand.name}`}
    >
      <Heading as="h2">Invoice {invoiceNumber}</Heading>
      <Text>Hi {customerName},</Text>
      <Text>Here is your invoice:</Text>
      <Text>
        <strong>Invoice number:</strong> {invoiceNumber}
        <br />
        <strong>Total due:</strong> {total}
        {dueDate ? (
          <>
            <br />
            <strong>Due date:</strong> {dueDate}
          </>
        ) : null}
      </Text>
      <EmailButton href={invoiceUrl}>View and pay invoice</EmailButton>
    </EmailLayout>
  );
}
