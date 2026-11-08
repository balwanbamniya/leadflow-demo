import { Heading, Text } from "@react-email/components";
import {
  type EmailBrand,
  EmailButton,
  EmailLayout,
} from "./_components/email-layout";

/** After a completed job: a thank-you and a one-tap link to leave a Google review. */
export function ReviewRequestEmail({
  brand,
  customerName,
  serviceType,
  reviewUrl,
}: {
  brand: EmailBrand;
  customerName: string;
  serviceType: string;
  reviewUrl: string;
}) {
  return (
    <EmailLayout brand={brand} preview={`How did we do, ${customerName}?`}>
      <Heading as="h2">Thanks for choosing {brand.name}</Heading>
      <Text>
        Hi {customerName}, we hope you're happy with your {serviceType}. If you
        have a minute, a short review helps other customers find us — and tells
        us what to keep doing.
      </Text>
      <EmailButton href={reviewUrl}>Leave a review</EmailButton>
    </EmailLayout>
  );
}
