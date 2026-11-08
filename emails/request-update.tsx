import { Heading, Text } from "@react-email/components";
import {
  type EmailBrand,
  EmailButton,
  EmailLayout,
} from "./_components/email-layout";

export type RequestUpdateKind =
  | "enquiry-received"
  | "booking-received"
  | "booking-confirmed"
  | "booking-declined"
  | "booking-cancelled";

const copy: Record<RequestUpdateKind, { heading: string; intro: string }> = {
  "enquiry-received": {
    heading: "We've got your request",
    intro:
      "Thanks for getting in touch. We'll review the details and come back to you with a quote shortly.",
  },
  "booking-received": {
    heading: "Booking request received",
    intro:
      "Thanks! We've pencilled you in and will confirm the time shortly — you'll get another email when we do.",
  },
  "booking-confirmed": {
    heading: "You're booked in",
    intro:
      "Your booking is confirmed. The calendar invite is attached, so you can add it in one tap.",
  },
  "booking-declined": {
    heading: "We couldn't take that booking",
    intro:
      "Sorry — we can't make the requested time work. Please pick another slot, or reply and we'll find one together.",
  },
  "booking-cancelled": {
    heading: "Booking cancelled",
    intro:
      "Your booking has been cancelled. You can book a new time whenever suits you.",
  },
};

/** Customer-facing updates for online requests; every one links back to the tracker. */
export function RequestUpdateEmail({
  brand,
  kind,
  name,
  details,
  note,
  trackerUrl,
}: {
  brand: EmailBrand;
  kind: RequestUpdateKind;
  name: string;
  /** e.g. ["Service: Consultation", "When: 24 Oct 2026, 11:00 am"] */
  details: string[];
  note?: string | null;
  trackerUrl: string;
}) {
  const { heading, intro } = copy[kind];
  return (
    <EmailLayout brand={brand} preview={heading}>
      <Heading as="h2">{heading}</Heading>
      <Text>Hi {name},</Text>
      <Text>{intro}</Text>
      {details.length > 0 ? (
        <Text>
          {details.map((line, index) => (
            <span key={line}>
              {index > 0 ? <br /> : null}
              {line}
            </span>
          ))}
        </Text>
      ) : null}
      {note ? <Text style={{ fontStyle: "italic" }}>“{note}”</Text> : null}
      <EmailButton href={trackerUrl}>View your request</EmailButton>
    </EmailLayout>
  );
}
