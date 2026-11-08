"use client";

import { MailIcon, MessageCircleIcon, PhoneIcon } from "lucide-react";
import { useState } from "react";
import { FormField } from "@/components/form-field";
import { HONEYPOT_FIELD } from "@/lib/public-form-fields";
import { Turnstile } from "./turnstile";

export type Attribution = {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  referrer?: string;
};

export type ContactDefaults = {
  name?: string;
  email?: string;
  phone?: string | null;
};

const CHANNELS = [
  { value: "email", label: "Email", icon: MailIcon },
  { value: "whatsapp", label: "WhatsApp", icon: MessageCircleIcon },
  { value: "phone", label: "Phone call", icon: PhoneIcon },
] as const;

const channelClass =
  "flex flex-1 cursor-pointer items-center justify-center gap-2 h-10 px-3 text-sm rounded-md border border-border bg-card transition-colors has-[:checked]:border-primary has-[:checked]:bg-accent has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring";

/** Matches the shared Label's type treatment for a fieldset legend. */
const legendClass = "text-[0.8125rem] leading-none font-medium text-foreground";

/** Hidden from people and assistive tech; bots that fill every field trip it. */
const honeypotClass = "absolute -left-[9999px] size-px overflow-hidden";

/** Who's asking and how to reach them — plus spam traps and campaign attribution. */
export function ContactFields({
  errors,
  defaults,
  attribution,
}: {
  errors?: Record<string, string[]>;
  defaults?: ContactDefaults;
  attribution?: Attribution;
}) {
  const [channel, setChannel] = useState<string>("email");
  const error = (field: string) => errors?.[field]?.[0];

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="name"
          label="Your name"
          autoComplete="name"
          defaultValue={defaults?.name}
          required
          error={error("name")}
        />
        <FormField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          defaultValue={defaults?.email}
          required
          error={error("email")}
        />
        <FormField
          id="phone"
          label={channel === "email" ? "Phone (optional)" : "Phone / WhatsApp"}
          type="tel"
          autoComplete="tel"
          placeholder="+91 98765 43210"
          defaultValue={defaults?.phone ?? undefined}
          required={channel !== "email"}
          error={error("phone")}
          className="sm:col-span-2"
        />
      </div>

      <fieldset className="space-y-2">
        <legend className={legendClass}>How should we get back to you?</legend>
        <div className="flex flex-wrap gap-2">
          {CHANNELS.map(({ value, label, icon: Icon }) => (
            <label key={value} className={channelClass}>
              <input
                type="radio"
                name="preferredContact"
                value={value}
                checked={channel === value}
                onChange={() => setChannel(value)}
                className="sr-only"
              />
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <div aria-hidden="true" className={honeypotClass}>
        <label>
          Leave this empty
          <input
            type="text"
            name={HONEYPOT_FIELD}
            tabIndex={-1}
            autoComplete="off"
          />
        </label>
      </div>
      {Object.entries(attribution ?? {}).map(([key, value]) =>
        value ? (
          <input key={key} type="hidden" name={key} value={value} />
        ) : null,
      )}
      <Turnstile />
    </div>
  );
}

export function FormMessage({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}
