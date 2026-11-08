import { Heading, Text } from "@react-email/components";
import {
  type EmailBrand,
  EmailButton,
  EmailLayout,
} from "./_components/email-layout";

/** Internal heads-up for the team: a new enquiry, booking request or quote response. */
export function TeamAlertEmail({
  brand,
  heading,
  lines,
  actionLabel,
  actionUrl,
}: {
  brand: EmailBrand;
  heading: string;
  lines: string[];
  actionLabel: string;
  actionUrl: string;
}) {
  return (
    <EmailLayout brand={brand} preview={heading} signOff={false}>
      <Heading as="h2">{heading}</Heading>
      {lines.map((line) => (
        <Text key={line} style={{ margin: "4px 0" }}>
          {line}
        </Text>
      ))}
      <EmailButton href={actionUrl}>{actionLabel}</EmailButton>
    </EmailLayout>
  );
}
