import { Heading, Section, Text } from "@react-email/components";
import {
  type EmailBrand,
  EmailButton,
  EmailLayout,
} from "./_components/email-layout";

type DigestLine = { label: string; detail?: string | null };

/** A team member's morning: today's jobs and the tasks due (or overdue). */
export function DailyDigestEmail({
  brand,
  name,
  dateLabel,
  appointments,
  tasks,
  overdueCount,
  pendingRequests,
  dashboardUrl,
}: {
  brand: EmailBrand;
  name: string;
  dateLabel: string;
  appointments: DigestLine[];
  tasks: DigestLine[];
  overdueCount: number;
  pendingRequests: number;
  dashboardUrl: string;
}) {
  const preview = `${appointments.length} job${appointments.length === 1 ? "" : "s"} and ${tasks.length} task${tasks.length === 1 ? "" : "s"} today`;
  return (
    <EmailLayout brand={brand} preview={preview} signOff={false}>
      <Heading as="h2">Good morning, {name.split(" ")[0]}</Heading>
      <Text>Here&apos;s your {dateLabel}.</Text>

      <Section>
        <Heading as="h3">Today&apos;s jobs</Heading>
        {appointments.length === 0 ? (
          <Text>Nothing booked.</Text>
        ) : (
          appointments.map((line) => (
            <Text
              key={`${line.label}${line.detail}`}
              style={{ margin: "4px 0" }}
            >
              <strong>{line.label}</strong>
              {line.detail ? ` — ${line.detail}` : ""}
            </Text>
          ))
        )}
      </Section>

      <Section>
        <Heading as="h3">Tasks due</Heading>
        {tasks.length === 0 ? (
          <Text>No tasks due.</Text>
        ) : (
          tasks.map((line) => (
            <Text
              key={`${line.label}${line.detail}`}
              style={{ margin: "4px 0" }}
            >
              • {line.label}
              {line.detail ? ` (${line.detail})` : ""}
            </Text>
          ))
        )}
        {overdueCount > 0 && (
          <Text style={{ color: "#b42318" }}>
            {overdueCount} of these {overdueCount === 1 ? "is" : "are"} overdue.
          </Text>
        )}
      </Section>

      {pendingRequests > 0 && (
        <Text>
          <strong>{pendingRequests}</strong> online booking request
          {pendingRequests === 1 ? " is" : "s are"} waiting for confirmation.
        </Text>
      )}

      <EmailButton href={dashboardUrl}>Open my dashboard</EmailButton>
    </EmailLayout>
  );
}
