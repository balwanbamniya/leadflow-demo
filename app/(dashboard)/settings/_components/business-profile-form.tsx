"use client";

import Image from "next/image";
import { useActionState, useState } from "react";
import { updateBusinessProfile } from "@/actions/settings";
import { MonogramMark } from "@/components/brand/monogram";
import { FileUpload } from "@/components/file-upload";
import { FormField, TextareaField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/action-state";
import { LOGO_FOLDER } from "@/lib/settings-options";
import { useSaveFeedback } from "./use-save-feedback";

const initialState: FormState = {};

const logoFrameClass =
  "flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-md bg-accent ring-1 ring-border/70";

export type BusinessProfileValues = {
  name: string;
  legalName: string | null;
  logoUrl: string | null;
  email: string | null;
  phone: string | null;
  whatsappNumber: string | null;
  website: string | null;
  address: string | null;
  taxId: string | null;
  taxLabel: string;
};

export function BusinessProfileForm({
  values,
}: {
  values: BusinessProfileValues;
}) {
  const [logoUrl, setLogoUrl] = useState(values.logoUrl ?? "");
  const [state, formAction, isPending] = useActionState(
    updateBusinessProfile,
    initialState,
  );
  useSaveFeedback(state, "Business profile saved");
  const error = (field: string) => state.errors?.[field]?.[0];

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="logoUrl" value={logoUrl} />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className={logoFrameClass}>
          {logoUrl ? (
            <Image
              src={logoUrl}
              alt="Business logo"
              width={80}
              height={80}
              className="size-full object-contain"
            />
          ) : (
            <MonogramMark className="h-12 w-10 text-foreground" />
          )}
        </div>
        <div className="flex-1 space-y-2">
          <FileUpload
            folder={LOGO_FOLDER}
            accept="image/*"
            onUploadComplete={(file) => setLogoUrl(file.url)}
          />
          <div className="flex items-center gap-3">
            <p className="text-xs text-muted-foreground">
              Square PNG or SVG works best — it heads every quote, invoice and
              client portal page.
            </p>
            {logoUrl && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setLogoUrl("")}
              >
                Remove
              </Button>
            )}
          </div>
          {error("logoUrl") && (
            <p className="text-xs text-destructive">{error("logoUrl")}</p>
          )}
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField
          id="name"
          label="Business name"
          defaultValue={values.name}
          required
          error={error("name")}
        />
        <FormField
          id="legalName"
          label="Legal name"
          hint="If different — printed under the name on documents."
          defaultValue={values.legalName ?? ""}
          error={error("legalName")}
        />
        <FormField
          id="email"
          label="Email"
          type="email"
          defaultValue={values.email ?? ""}
          error={error("email")}
        />
        <FormField
          id="phone"
          label="Phone"
          type="tel"
          defaultValue={values.phone ?? ""}
          error={error("phone")}
        />
        <FormField
          id="whatsappNumber"
          label="WhatsApp number"
          type="tel"
          hint="With country code, e.g. +91 98765 43210."
          defaultValue={values.whatsappNumber ?? ""}
          error={error("whatsappNumber")}
        />
        <FormField
          id="website"
          label="Website"
          type="url"
          placeholder="https://"
          defaultValue={values.website ?? ""}
          error={error("website")}
        />
        <TextareaField
          id="address"
          label="Address"
          rows={3}
          defaultValue={values.address ?? ""}
          error={error("address")}
          className="sm:col-span-2"
        />
        <FormField
          id="taxId"
          label={values.taxLabel === "GST" ? "GSTIN" : "Tax registration no."}
          hint="Leave blank if you aren't registered."
          defaultValue={values.taxId ?? ""}
          error={error("taxId")}
        />
      </div>

      <Button type="submit" disabled={isPending}>
        {isPending ? "Saving…" : "Save profile"}
      </Button>
    </form>
  );
}
