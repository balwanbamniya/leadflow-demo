import { Heading, Text } from "@react-email/components";
import { type EmailBrand, EmailLayout } from "./_components/email-layout";

export function AppointmentReminderEmail({
  brand,
  customerName,
  title,
  serviceType,
  startTime,
}: {
  brand: EmailBrand;
  customerName: string;
  title: string;
  serviceType: string;
  startTime: string;
}) {
  return (
    <EmailLayout brand={brand} preview="Reminder: your appointment is tomorrow">
      <Heading as="h2">Appointment reminder</Heading>
      <Text>Hi {customerName},</Text>
      <Text>This is a reminder that you have an upcoming appointment:</Text>
      <Text>
        <strong>Title:</strong> {title}
        <br />
        <strong>Service:</strong> {serviceType}
        <br />
        <strong>Starts:</strong> {startTime}
      </Text>
      <Text>See you soon.</Text>
    </EmailLayout>
  );
}
