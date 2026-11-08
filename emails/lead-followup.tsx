import { Heading, Text } from "@react-email/components";
import { type EmailBrand, EmailLayout } from "./_components/email-layout";

export function LeadFollowupEmail({
  brand,
  name,
  body,
}: {
  brand: EmailBrand;
  name: string;
  body: string;
}) {
  return (
    <EmailLayout
      brand={brand}
      preview="Following up on your enquiry"
      signOff={false}
    >
      <Heading as="h2">Hi {name},</Heading>
      <Text style={{ whiteSpace: "pre-wrap" }}>{body}</Text>
    </EmailLayout>
  );
}
