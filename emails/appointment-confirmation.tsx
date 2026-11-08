import { Heading, Text } from "@react-email/components";
import { type EmailBrand, EmailLayout } from "./_components/email-layout";

export function AppointmentConfirmationEmail({
  brand,
  customerName,
  title,
  serviceType,
  startTime,
  endTime,
}: {
  brand: EmailBrand;
  customerName: string;
  title: string;
  serviceType: string;
  startTime: string;
  endTime: string;
}) {
  return (
    <EmailLayout brand={brand} preview="Your appointment is confirmed">
      <Heading as="h2">Appointment confirmed</Heading>
      <Text>Hi {customerName},</Text>
      <Text>Your appointment has been booked. Here are the details:</Text>
      <Text>
        <strong>Title:</strong> {title}
        <br />
        <strong>Service:</strong> {serviceType}
        <br />
        <strong>Starts:</strong> {startTime}
        <br />
        <strong>Ends:</strong> {endTime}
      </Text>
      <Text>We look forward to seeing you.</Text>
    </EmailLayout>
  );
}
