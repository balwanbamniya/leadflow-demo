import { Heading, Text } from "@react-email/components";
import {
  type EmailBrand,
  EmailButton,
  EmailLayout,
} from "./_components/email-layout";

export function VerifyEmail({
  brand,
  name,
  url,
}: {
  brand: EmailBrand;
  name: string;
  url: string;
}) {
  return (
    <EmailLayout brand={brand} preview="Confirm your email address">
      <Heading as="h2">Confirm your email, {name}</Heading>
      <Text>
        Confirming your address connects any bookings, quotes and invoices we
        already have on file for you to your client portal.
      </Text>
      <EmailButton href={url}>Confirm email</EmailButton>
      <Text style={{ color: "#71717a", fontSize: "12px" }}>
        If you didn&apos;t create an account, you can ignore this email.
      </Text>
    </EmailLayout>
  );
}
