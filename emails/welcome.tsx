import { Heading, Text } from "@react-email/components";
import { type EmailBrand, EmailLayout } from "./_components/email-layout";

export function WelcomeEmail({
  brand,
  name,
}: {
  brand: EmailBrand;
  name: string;
}) {
  return (
    <EmailLayout brand={brand} preview={`Welcome to ${brand.name}`}>
      <Heading as="h2">Welcome, {name}!</Heading>
      <Text>Your client account has been created.</Text>
      <Text>
        Sign in any time to see your requests, appointments and invoices, and to
        message us.
      </Text>
    </EmailLayout>
  );
}
