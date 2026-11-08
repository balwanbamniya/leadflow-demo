import { Heading, Text } from "@react-email/components";
import {
  type EmailBrand,
  EmailButton,
  EmailLayout,
} from "./_components/email-layout";

export function TeamInviteEmail({
  brand,
  name,
  url,
}: {
  brand: EmailBrand;
  name: string;
  url: string;
}) {
  return (
    <EmailLayout brand={brand} preview={`You've been added to ${brand.name}`}>
      <Heading as="h2">Welcome to the team, {name}</Heading>
      <Text>
        You've been given access to {brand.name}'s workspace, where enquiries,
        bookings and customers are managed.
      </Text>
      <Text>Choose a password to sign in for the first time:</Text>
      <EmailButton href={url}>Set my password</EmailButton>
      <Text style={{ color: "#71717a", fontSize: "12px" }}>
        The link works for 48 hours. Ask the business owner to resend it if it
        expires.
      </Text>
    </EmailLayout>
  );
}
