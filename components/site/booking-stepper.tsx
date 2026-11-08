"use client";

import { CheckCircle2Icon, ChevronLeftIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useActionState, useEffect, useState } from "react";
import { type PublicFormState, requestBooking } from "@/actions/public";
import { TextareaField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CtaButton } from "@/components/ui/cta-button";
import { businessTimeZone } from "@/lib/time";
import { useKeepValuesSubmit } from "@/lib/use-keep-values-submit";
import { cn } from "@/lib/utils";
import {
  type Attribution,
  type ContactDefaults,
  ContactFields,
  FormMessage,
} from "./contact-fields";
import { servicePrice } from "./service-card";

export type BookableService = {
  id: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  priceFrom: string | null;
};

type Day = { day: string; slots: string[] };

const STEPS = ["Service", "Time", "Your details"] as const;

const optionClass =
  "w-full text-left p-4 rounded-lg border border-border bg-card transition-colors hover:border-foreground/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const selectedClass = "border-primary bg-accent";
const dayChipClass =
  "flex w-20 shrink-0 flex-col items-center gap-0.5 py-2 rounded-md border border-border bg-card text-sm transition-colors hover:border-foreground/30";
const timeClass =
  "h-10 rounded-md border border-border bg-card text-sm font-medium tabular transition-colors hover:border-foreground/30";

const dayLabel = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const longDay = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const timeLabel = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: businessTimeZone,
});

const asUtcNoon = (day: string) => new Date(`${day}T12:00:00Z`);

const initialState: PublicFormState = {};

/**
 * The public booking flow: pick a service, a free slot (computed from
 * opening hours, existing bookings and time off), then contact details.
 */
export function BookingStepper({
  services,
  currency,
  initialServiceId,
  defaults,
  attribution,
  embedded = false,
}: {
  services: BookableService[];
  currency: string;
  initialServiceId?: string;
  defaults?: ContactDefaults;
  attribution?: Attribution;
  /** In an iframe on the client's own site: finish inline instead of navigating. */
  embedded?: boolean;
}) {
  const router = useRouter();
  const [step, setStep] = useState(initialServiceId ? 1 : 0);
  const [serviceId, setServiceId] = useState(initialServiceId ?? "");
  const [days, setDays] = useState<Day[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [day, setDay] = useState("");
  const [startTime, setStartTime] = useState("");
  const [state, formAction, isPending] = useActionState(
    requestBooking,
    initialState,
  );
  const keepValuesSubmit = useKeepValuesSubmit(formAction);

  const service = services.find((entry) => entry.id === serviceId);

  useEffect(() => {
    if (!serviceId) return;
    let cancelled = false;
    setDays(null);
    setLoadError(null);
    setDay("");
    setStartTime("");
    fetch(`/api/site/availability?serviceId=${serviceId}`)
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const body = (await response.json()) as { days: Day[] };
        if (!cancelled) {
          setDays(body.days);
          setDay(body.days[0]?.day ?? "");
        }
      })
      .catch(() => {
        if (!cancelled)
          setLoadError("We couldn't load free times. Please refresh.");
      });
    return () => {
      cancelled = true;
    };
  }, [serviceId]);

  useEffect(() => {
    if (state.ok && state.token && !embedded) {
      router.push(`/site/request/${state.token}`);
    }
    // A slot taken meanwhile sends the visitor back to pick another.
    if (state.errors?.startTime) setStep(1);
  }, [state, embedded, router]);

  if (state.ok && embedded) {
    return (
      <Card>
        <CardContent className="space-y-4 py-6 text-center">
          <CheckCircle2Icon
            className="mx-auto size-10 text-success"
            aria-hidden="true"
          />
          <p className="font-display text-xl font-bold">Request sent</p>
          <p className="text-sm text-muted-foreground">
            We've emailed you the details and will confirm shortly.
          </p>
          <a
            href={`/site/request/${state.token}`}
            target="_blank"
            rel="noreferrer"
            className="text-sm font-medium text-link hover:underline"
          >
            Track your request
          </a>
        </CardContent>
      </Card>
    );
  }

  const selectedDay = days?.find((entry) => entry.day === day);

  return (
    <div className="space-y-6">
      <ol
        className="flex items-center gap-2 text-xs"
        aria-label="Booking steps"
      >
        {STEPS.map((label, index) => (
          <li
            key={label}
            aria-current={index === step ? "step" : undefined}
            className={cn(
              "flex items-center gap-2 eyebrow",
              index === step ? "text-foreground" : "text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "flex size-6 items-center justify-center rounded-full border text-[0.6875rem]",
                index <= step
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border",
              )}
            >
              {index + 1}
            </span>
            <span className="hidden sm:inline">{label}</span>
            {index < STEPS.length - 1 && (
              <span className="h-px w-6 bg-border" aria-hidden="true" />
            )}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {services.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => {
                setServiceId(entry.id);
                setStep(1);
              }}
              className={cn(
                optionClass,
                entry.id === serviceId && selectedClass,
              )}
            >
              <p className="font-display text-base font-semibold">
                {entry.name}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {entry.durationMinutes} min ·{" "}
                {servicePrice(entry.priceFrom, currency)}
              </p>
              {entry.description && (
                <p className="mt-2 text-sm text-muted-foreground">
                  {entry.description}
                </p>
              )}
            </button>
          ))}
          {services.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Online booking isn't open right now —{" "}
              <Link href="/site/quote" className="text-link hover:underline">
                send us a request
              </Link>{" "}
              instead.
            </p>
          )}
        </div>
      )}

      {step === 1 && service && (
        <div className="space-y-5">
          <BackButton onClick={() => setStep(0)}>
            {service.name} · {service.durationMinutes} min
          </BackButton>
          {loadError && <FormMessage message={loadError} />}
          {!days && !loadError && (
            <p className="text-sm text-muted-foreground">Finding free times…</p>
          )}
          {days && days.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No free times in the coming weeks.{" "}
              <Link href="/site/quote" className="text-link hover:underline">
                Send a request
              </Link>{" "}
              and we'll find one for you.
            </p>
          )}
          {days && days.length > 0 && (
            <>
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
                {days.map((entry) => (
                  <button
                    key={entry.day}
                    type="button"
                    aria-pressed={entry.day === day}
                    onClick={() => {
                      setDay(entry.day);
                      setStartTime("");
                    }}
                    className={cn(
                      dayChipClass,
                      entry.day === day && selectedClass,
                    )}
                  >
                    {dayLabel
                      .formatToParts(asUtcNoon(entry.day))
                      .filter((part) => part.type !== "literal")
                      .map((part) => (
                        <span
                          key={part.type}
                          className={cn(
                            part.type === "day"
                              ? "font-display text-lg font-bold leading-none"
                              : "text-xs text-muted-foreground",
                          )}
                        >
                          {part.value}
                        </span>
                      ))}
                  </button>
                ))}
              </div>
              {selectedDay && (
                <div className="space-y-3">
                  <p className="text-sm font-medium">
                    {longDay.format(asUtcNoon(selectedDay.day))}
                  </p>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {selectedDay.slots.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        aria-pressed={slot === startTime}
                        onClick={() => {
                          setStartTime(slot);
                          setStep(2);
                        }}
                        className={cn(
                          timeClass,
                          slot === startTime && selectedClass,
                        )}
                      >
                        {timeLabel.format(new Date(slot))}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
          <FormMessage message={state.errors?.startTime?.[0]} />
        </div>
      )}

      {step === 2 && service && startTime && (
        <form onSubmit={keepValuesSubmit} className="space-y-6">
          <BackButton onClick={() => setStep(1)}>
            {service.name} · {longDay.format(asUtcNoon(day))},{" "}
            {timeLabel.format(new Date(startTime))}
          </BackButton>
          <input type="hidden" name="serviceId" value={service.id} />
          <input type="hidden" name="startTime" value={startTime} />
          <ContactFields
            errors={state.errors}
            defaults={defaults}
            attribution={attribution}
          />
          <TextareaField
            id="notes"
            label="Anything we should know? (optional)"
            rows={3}
            error={state.errors?.notes?.[0]}
          />
          <FormMessage message={state.error} />
          <CtaButton
            type="submit"
            disabled={isPending}
            className="w-full sm:w-auto"
          >
            {isPending ? "Sending…" : "Request this time"}
          </CtaButton>
        </form>
      )}
    </div>
  );
}

function BackButton({
  onClick,
  children,
}: {
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={onClick}
      className="-ml-2 text-muted-foreground"
    >
      <ChevronLeftIcon aria-hidden="true" />
      {children}
    </Button>
  );
}
