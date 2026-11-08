import type { ReactNode } from "react";
import { CopyButton } from "@/components/copy-button";
import { Badge } from "@/components/ui/badge";
import { inboxAddress, isInboundEmailConfigured } from "@/lib/channels/email";
import { isWhatsAppConfigured } from "@/lib/channels/whatsapp";
import { isEmailConfigured } from "@/lib/email";
import { env, features } from "@/lib/env";
import { isRazorpayConfigured } from "@/lib/razorpay";

type Status = { label: string; variant: "success" | "warning" | "neutral" };

const connected: Status = { label: "Connected", variant: "success" };
const missing: Status = { label: "Not configured", variant: "warning" };

function IntegrationRow({
  name,
  status,
  children,
}: {
  name: string;
  status: Status;
  children: ReactNode;
}) {
  return (
    <li className="space-y-2 border-b border-hairline py-4 last:border-0">
      <div className="flex items-center justify-between gap-4">
        <p className="font-medium text-foreground">{name}</p>
        <Badge variant={status.variant}>{status.label}</Badge>
      </div>
      <div className="space-y-2 text-sm text-muted-foreground">{children}</div>
    </li>
  );
}

/** Read-only status of each third-party service; keys live in the deployment's environment. */
export function IntegrationsPanel() {
  const appUrl = env.BETTER_AUTH_URL.replace(/\/$/, "");
  const razorpayKey = env.RAZORPAY_KEY_ID ?? "";
  const webhookUrl = `${appUrl}/api/razorpay/webhook`;
  const whatsappWebhookUrl = `${appUrl}/api/webhooks/whatsapp`;
  const emailWebhookUrl = `${appUrl}/api/webhooks/email`;
  const widgetSnippet = `<div data-leadflow="book"></div><script src="${appUrl}/embed.js" async></script>`;
  const sender = env.EMAIL_FROM || "onboarding@resend.dev";
  const usesTestSender = sender.includes("@resend.dev");

  return (
    <ul>
      <IntegrationRow name="Booking page & website widget" status={connected}>
        <p>
          Your public storefront lives at{" "}
          <a href={appUrl || "/"} className="text-link hover:underline">
            {appUrl || "/"}
          </a>
          . To add booking to an existing website (such as your portfolio or
          agency site), paste:
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <code className="font-mono text-xs text-foreground break-all">
            {widgetSnippet}
          </code>
          <CopyButton value={widgetSnippet} label="Snippet" />
        </div>
        <p>Use data-leadflow=&quot;quote&quot; for the quote form instead.</p>
        {!features.turnstile && (
          <p className="text-warning">
            Spam protection is honeypot + rate limits only. Add Cloudflare
            Turnstile keys (TURNSTILE_SECRET_KEY,
            NEXT_PUBLIC_TURNSTILE_SITE_KEY) for a bot check.
          </p>
        )}
      </IntegrationRow>

      <IntegrationRow
        name="Razorpay — online payments"
        status={isRazorpayConfigured() ? connected : missing}
      >
        {isRazorpayConfigured() && (
          <p>
            {razorpayKey.startsWith("rzp_test_")
              ? "Test mode: no real money moves."
              : "Live mode: customers are charged."}
          </p>
        )}
        <p>
          Webhook URL (Razorpay dashboard → Webhooks, events payment.captured,
          payment.failed, order.paid, refund.processed):
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <code className="font-mono text-xs text-foreground break-all">
            {webhookUrl}
          </code>
          <CopyButton value={webhookUrl} label="Webhook URL" />
        </div>
        {!env.RAZORPAY_WEBHOOK_SECRET && (
          <p className="text-warning">
            RAZORPAY_WEBHOOK_SECRET is missing, so webhooks are rejected.
          </p>
        )}
      </IntegrationRow>

      <IntegrationRow
        name="Resend — email"
        status={isEmailConfigured() ? connected : missing}
      >
        <p>
          Sending as{" "}
          <span className="font-mono text-xs text-foreground">{sender}</span>.
        </p>
        {usesTestSender && (
          <p className="text-warning">
            That's Resend's shared test domain, which only delivers to your own
            Resend account. Set EMAIL_FROM to an address on a domain you've
            verified in Resend before customers rely on emails.
          </p>
        )}
      </IntegrationRow>

      <IntegrationRow
        name="Cloudinary — files and logos"
        status={features.uploads ? connected : missing}
      >
        <p>Stores customer files, avatars and your logo.</p>
      </IntegrationRow>

      <IntegrationRow
        name="OpenAI — enquiry summaries and drafts"
        status={features.ai ? connected : missing}
      >
        <p>Powers “Summarize enquiry” and “Draft follow-up email”.</p>
      </IntegrationRow>

      <IntegrationRow
        name="Daily jobs"
        status={features.cron ? connected : missing}
      >
        <p>Sends next-day appointment reminders every morning.</p>
      </IntegrationRow>

      <IntegrationRow
        name="WhatsApp Business — Meta Cloud API"
        status={isWhatsAppConfigured() ? connected : missing}
      >
        {isWhatsAppConfigured() ? (
          <p>
            Incoming WhatsApp messages land in the inbox; new numbers become
            leads automatically.
          </p>
        ) : (
          <p>
            Add WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN (a permanent
            System User token) in your environment to send and receive WhatsApp
            messages.
          </p>
        )}
        <p>
          Callback URL (Meta app → WhatsApp → Configuration, subscribe to the{" "}
          <span className="font-mono text-xs">messages</span> field):
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <code className="font-mono text-xs text-foreground break-all">
            {whatsappWebhookUrl}
          </code>
          <CopyButton value={whatsappWebhookUrl} label="Callback URL" />
        </div>
        {!env.WHATSAPP_VERIFY_TOKEN && (
          <p className="text-warning">
            Set WHATSAPP_VERIFY_TOKEN to any secret string and enter the same
            value as the Verify token in Meta.
          </p>
        )}
        {!env.WHATSAPP_APP_SECRET && (
          <p className="text-warning">
            WHATSAPP_APP_SECRET is missing, so webhook deliveries are rejected
            (it verifies Meta's signature).
          </p>
        )}
      </IntegrationRow>

      <IntegrationRow
        name="Inbound email — Resend"
        status={isInboundEmailConfigured() ? connected : missing}
      >
        <p>
          Emails to your inbox address become conversations (and leads), and
          customers' replies to your emails thread back automatically.
        </p>
        {inboxAddress() ? (
          <p>
            Inbox address:{" "}
            <span className="font-mono text-xs text-foreground">
              {inboxAddress()}
            </span>{" "}
            — or auto-forward your existing enquiries mailbox (e.g. Gmail) to
            it.
          </p>
        ) : (
          <p className="text-warning">
            Set INBOUND_EMAIL_DOMAIN to the domain receiving mail in Resend
            (your own subdomain or the free *.resend.app address).
          </p>
        )}
        <p>Webhook URL (Resend → Webhooks, event email.received):</p>
        <div className="flex flex-wrap items-center gap-2">
          <code className="font-mono text-xs text-foreground break-all">
            {emailWebhookUrl}
          </code>
          <CopyButton value={emailWebhookUrl} label="Webhook URL" />
        </div>
        {!env.RESEND_WEBHOOK_SECRET && (
          <p className="text-warning">
            RESEND_WEBHOOK_SECRET is missing, so inbound emails are rejected.
          </p>
        )}
      </IntegrationRow>
    </ul>
  );
}
