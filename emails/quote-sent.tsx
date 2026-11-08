import { Heading, Text } from "@react-email/components";
import {
  type EmailBrand,
  EmailButton,
  EmailLayout,
} from "./_components/email-layout";

export function QuoteSentEmail({
  brand,
  customerName,
  quoteNumber,
  total,
  validUntil,
  quoteUrl,
}: {
  brand: EmailBrand;
  customerName: string;
  quoteNumber: string;
  /** Already formatted in the business currency. */
  total: string;
  /** Already formatted, e.g. "07 Mar 2026". */
  validUntil: string | null;
  /** The public quote page, where they can accept or decline. */
  quoteUrl: string;
}) {
  return (
    <EmailLayout
      brand={brand}
      preview={`Your quote ${quoteNumber} from ${brand.name}`}
    >
      <Heading as="h2">Quote {quoteNumber}</Heading>
      <Text>Hi {customerName},</Text>
      <Text>We've prepared a quote for you. Here are the details:</Text>
      <Text>
        <strong>Quote number:</strong> {quoteNumber}
        <br />
        <strong>Total:</strong> {total}
        {validUntil ? (
          <>
            <br />
            <strong>Valid until:</strong> {validUntil}
          </>
        ) : null}
      </Text>
      <EmailButton href={quoteUrl}>View and accept quote</EmailButton>
      <Text>
        Reply to this email if you have any questions — we look forward to
        working with you.
      </Text>
    </EmailLayout>
  );
}
