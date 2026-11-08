"use client";

import { useActionState, useEffect, useState } from "react";
import { saveMessageTemplate } from "@/actions/inbox";
import { FormField, TextareaField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { FormState } from "@/lib/action-state";
import { useKeepValuesSubmit } from "@/lib/use-keep-values-submit";
import { useSaveFeedback } from "./use-save-feedback";

const initialState: FormState = {};

export type TemplateValues = {
  id: string;
  name: string;
  body: string;
  whatsappTemplateName: string | null;
  whatsappLanguage: string;
};

/** Add (no `template`) or edit a canned reply. */
export function TemplateDialog({ template }: { template?: TemplateValues }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, isPending] = useActionState(
    saveMessageTemplate,
    initialState,
  );
  const keepValuesSubmit = useKeepValuesSubmit(formAction);
  useSaveFeedback(state, template ? "Reply updated" : "Reply added");
  const error = (field: string) => state.errors?.[field]?.[0];

  useEffect(() => {
    if (state.ok) setOpen(false);
  }, [state]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          template ? (
            <Button variant="ghost" size="sm">
              Edit
            </Button>
          ) : (
            <Button size="sm">Add canned reply</Button>
          )
        }
      />
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {template ? "Edit canned reply" : "New canned reply"}
          </DialogTitle>
          <DialogDescription>
            Placeholders: {"{{name}}"}, {"{{business_name}}"},{" "}
            {"{{booking_link}}"}, {"{{quote_link}}"}, {"{{pay_link}}"}.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={keepValuesSubmit} className="space-y-4">
          <input type="hidden" name="id" value={template?.id ?? ""} />
          <FormField
            id={`template-name-${template?.id ?? "new"}`}
            name="name"
            label="Name"
            defaultValue={template?.name}
            required
            error={error("name")}
          />
          <TextareaField
            id={`template-body-${template?.id ?? "new"}`}
            name="body"
            label="Message"
            rows={5}
            defaultValue={template?.body}
            required
            error={error("body")}
          />
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_7rem]">
            <FormField
              id={`template-whatsappTemplateName-${template?.id ?? "new"}`}
              name="whatsappTemplateName"
              label="Meta template name (optional)"
              placeholder="e.g. booking_link_v1"
              defaultValue={template?.whatsappTemplateName ?? ""}
              hint="Link an approved WhatsApp template so this can be sent after the 24-hour window. Its {{1}}, {{2}}… must match the placeholders above, in order."
              error={error("whatsappTemplateName")}
            />
            <FormField
              id={`template-whatsappLanguage-${template?.id ?? "new"}`}
              name="whatsappLanguage"
              label="Language"
              defaultValue={template?.whatsappLanguage ?? "en"}
              error={error("whatsappLanguage")}
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Saving…" : "Save reply"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
