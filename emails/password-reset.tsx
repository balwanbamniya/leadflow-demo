import { Heading, Text } from "@react-email/components";
import {
  type EmailBrand,
  EmailButton,
  EmailLayout,
} from "./_components/email-layout";

export function PasswordResetEmail({
  brand,
  name,
  url,
}: {
  brand: EmailBrand;
  name: string;
  url: string;
}) {
  return (
    <EmailLayout brand={brand} preview="Reset your password">
      <Heading as="h2">Reset your password</Heading>
      <Text>Hi {name},</Text>
      <Text>
        Someone asked to reset the password for your {brand.name} account. Use
        the button below to choose a new one.
      </Text>
      <EmailButton href={url}>Choose a new password</EmailButton>
      <Text style={{ color: "#71717a", fontSize: "12px" }}>
        The link works for 48 hours. If you didn&apos;t ask for this, you can
        ignore this email — your password stays the same.
      </Text>
    </EmailLayout>
  );
}
