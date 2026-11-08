"use client";

import { CheckCircle2Icon, FileIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { type PublicFormState, requestQuote } from "@/actions/public";
import { FileUpload, type UploadedFile } from "@/components/file-upload";
import { FormField, TextareaField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CtaButton } from "@/components/ui/cta-button";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { useKeepValuesSubmit } from "@/lib/use-keep-values-submit";
import {
  type Attribution,
  type ContactDefaults,
  ContactFields,
  FormMessage,
} from "./contact-fields";

const MAX_FILES = 5;
const MAX_BYTES = 10 * 1024 * 1024;

const initialState: PublicFormState = {};

/** "Request a quote": what the job is, where and when, photos, and how to reach them. */
export function QuoteRequestForm({
  services,
  initialServiceId,
  today,
  defaults,
  attribution,
  embedded = false,
}: {
  services: { id: string; name: string }[];
  initialServiceId?: string;
  /** Business-timezone "yyyy-MM-dd", the earliest preferred date. */
  today: string;
  defaults?: ContactDefaults;
  attribution?: Attribution;
  embedded?: boolean;
}) {
  const router = useRouter();
  const [attachments, setAttachments] = useState<UploadedFile[]>([]);
  // Uploads share one folder per form; it comes back with the first upload.
  const [intakeFolder, setIntakeFolder] = useState("");
  const [state, formAction, isPending] = useActionState(
    requestQuote,
    initialState,
  );
  const keepValuesSubmit = useKeepValuesSubmit(formAction);
  const error = (field: string) => state.errors?.[field]?.[0];

  useEffect(() => {
    if (state.ok && state.token && !embedded) {
      router.push(`/site/request/${state.token}`);
    }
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
            We'll review it and send your quote by email.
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

  return (
    <form onSubmit={keepValuesSubmit} className="space-y-6">
      <input
        type="hidden"
        name="attachments"
        value={JSON.stringify(attachments)}
      />
      <input type="hidden" name="intakeFolder" value={intakeFolder} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="serviceId">What do you need?</Label>
          <NativeSelect
            id="serviceId"
            name="serviceId"
            defaultValue={initialServiceId ?? ""}
            className="w-full"
          >
            <NativeSelectOption value="">
              Not sure / something else
            </NativeSelectOption>
            {services.map((service) => (
              <NativeSelectOption key={service.id} value={service.id}>
                {service.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <TextareaField
          id="details"
          label="Tell us about the job"
          rows={5}
          required
          placeholder="What needs doing, sizes or quantities, anything special…"
          error={error("details")}
          className="sm:col-span-2"
        />
        <FormField
          id="address"
          label="Address or area (optional)"
          autoComplete="street-address"
          error={error("address")}
          className="sm:col-span-2"
        />
        <FormField
          id="preferredDate"
          label="Preferred date (optional)"
          type="date"
          min={today}
          error={error("preferredDate")}
        />
        <FormField
          id="budget"
          label="Budget (optional)"
          placeholder="e.g. around ₹10,000"
          error={error("budget")}
        />
      </div>

      <div className="space-y-3">
        <Label>Photos or documents (optional, up to {MAX_FILES})</Label>
        {attachments.length > 0 && (
          <ul className="space-y-2">
            {attachments.map((file) => (
              <li
                key={file.publicId}
                className="flex items-center gap-3 rounded-md border border-border p-2 text-sm"
              >
                <FileIcon
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate">{file.name}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${file.name}`}
                  onClick={() =>
                    setAttachments((current) =>
                      current.filter(
                        (entry) => entry.publicId !== file.publicId,
                      ),
                    )
                  }
                >
                  <XIcon aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {attachments.length < MAX_FILES && (
          <FileUpload
            folder={intakeFolder}
            signEndpoint="/api/site/upload"
            accept="image/*,application/pdf"
            maxBytes={MAX_BYTES}
            resetAfterUpload
            onUploadComplete={(file) => {
              setIntakeFolder(file.publicId.split("/").slice(0, 3).join("/"));
              setAttachments((current) => [...current, file]);
            }}
          />
        )}
      </div>

      <ContactFields
        errors={state.errors}
        defaults={defaults}
        attribution={attribution}
      />
      <FormMessage message={state.error} />
      <CtaButton
        type="submit"
        disabled={isPending}
        className="w-full sm:w-auto"
      >
        {isPending ? "Sending…" : "Send my request"}
      </CtaButton>
    </form>
  );
}
