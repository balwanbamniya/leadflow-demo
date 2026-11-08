import { PasswordForm } from "@/components/account/password-form";
import { PageHeader } from "@/components/page-header";
import { SegmentedNav } from "@/components/segmented-nav";
import { getBusinessHours, getBusinessSettings } from "@/lib/business";
import { requireStaff } from "@/lib/dal";
import { businessTimeZone } from "@/lib/time";
import { AutoReplyForm } from "./_components/auto-reply-form";
import { BookingRulesForm } from "./_components/booking-rules-form";
import { BusinessHoursForm } from "./_components/business-hours-form";
import { BusinessProfileForm } from "./_components/business-profile-form";
import { DocumentSettingsForm } from "./_components/document-settings-form";
import { IntegrationsPanel } from "./_components/integrations-panel";
import { ProfileForm } from "./_components/profile-form";
import { ReviewSettingsForm } from "./_components/review-settings-form";
import { ServicesPanel } from "./_components/services-panel";
import { SettingsSection } from "./_components/settings-section";
import { TemplatesPanel } from "./_components/templates-panel";
import { TimeOffPanel } from "./_components/time-off-panel";

const TABS = [
  { id: "account", label: "Account", ownerOnly: false },
  { id: "business", label: "Business", ownerOnly: true },
  { id: "services", label: "Services", ownerOnly: true },
  { id: "hours", label: "Hours & booking", ownerOnly: true },
  { id: "inbox", label: "Inbox", ownerOnly: true },
  { id: "integrations", label: "Integrations", ownerOnly: true },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const user = await requireStaff();
  const isOwner = user.role === "owner";
  const tabs = TABS.filter((tab) => isOwner || !tab.ownerOnly);
  const requested = (await searchParams).tab;
  const tab: TabId = tabs.find((t) => t.id === requested)?.id ?? "account";

  const settings = tab === "account" ? null : await getBusinessSettings();

  return (
    <div className="space-y-10">
      <PageHeader eyebrow="§ VIII — Preferences" title="Settings" />
      {tabs.length > 1 && (
        <SegmentedNav
          label="Settings sections"
          className="flex-wrap"
          items={tabs.map((t) => ({
            label: t.label,
            href: { pathname: "/settings", query: { tab: t.id } },
            active: t.id === tab,
          }))}
        />
      )}

      {tab === "account" && (
        <>
          <SettingsSection
            numeral="I"
            title="Profile"
            description="Your name and avatar as shown across the dashboard."
          >
            <ProfileForm
              user={{
                id: user.id,
                name: user.name,
                email: user.email,
                image: user.image ?? null,
                role: user.role ?? null,
              }}
            />
          </SettingsSection>
          <SettingsSection
            numeral="II"
            title="Password"
            description="Update the password used to sign in."
          >
            <PasswordForm />
          </SettingsSection>
        </>
      )}

      {tab === "business" && settings && (
        <>
          <SettingsSection
            numeral="I"
            title="Business profile"
            description="Who customers see on quotes, invoices, emails and the client portal."
          >
            <BusinessProfileForm values={settings} />
          </SettingsSection>
          <SettingsSection
            numeral="II"
            title="Documents & tax"
            description="Currency, tax, numbering and the defaults new quotes and invoices start from."
          >
            <DocumentSettingsForm values={settings} />
          </SettingsSection>
        </>
      )}

      {tab === "services" && settings && (
        <SettingsSection
          numeral="I"
          title="Services"
          description="What you sell. Quotes add them as line items, appointments book them, and the booking page will list the public ones."
        >
          <ServicesPanel currency={settings.currency} />
        </SettingsSection>
      )}

      {tab === "hours" && settings && (
        <>
          <SettingsSection
            numeral="I"
            title="Opening hours"
            description="When customers can book. Add a second range for a lunch break."
          >
            <BusinessHoursForm hours={await getBusinessHours()} />
          </SettingsSection>
          <SettingsSection
            numeral="II"
            title="Booking rules"
            description="How far ahead, how much notice, and whether bookings need your confirmation."
          >
            <BookingRulesForm values={settings} timeZone={businessTimeZone} />
          </SettingsSection>
          <SettingsSection
            numeral="III"
            title="Time off"
            description="Holidays close the whole business; leave blocks one person."
          >
            <TimeOffPanel />
          </SettingsSection>
        </>
      )}

      {tab === "inbox" && settings && (
        <>
          <SettingsSection
            numeral="I"
            title="Canned replies"
            description="Reusable messages for the inbox composer. Link one to an approved Meta template to send it after WhatsApp's 24-hour window."
          >
            <TemplatesPanel />
          </SettingsSection>
          <SettingsSection
            numeral="II"
            title="WhatsApp auto-reply"
            description="An instant greeting for people messaging you for the first time."
          >
            <AutoReplyForm value={settings.whatsappAutoReply} />
          </SettingsSection>
          <SettingsSection
            numeral="III"
            title="Review requests"
            description="After a job, ask happy customers for a Google review — the cheapest marketing there is."
          >
            <ReviewSettingsForm
              googleReviewUrl={settings.googleReviewUrl}
              autoReviewRequests={settings.autoReviewRequests}
            />
          </SettingsSection>
        </>
      )}

      {tab === "integrations" && (
        <SettingsSection
          numeral="I"
          title="Integrations"
          description="Connected services. Keys are set in the deployment environment, never in the browser."
        >
          <IntegrationsPanel />
        </SettingsSection>
      )}
    </div>
  );
}
