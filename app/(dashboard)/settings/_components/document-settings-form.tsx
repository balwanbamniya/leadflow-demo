"use client";

import { useActionState, useState } from "react";
import { updateDocumentSettings } from "@/actions/settings";
import { FormField, SwitchField, TextareaField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { FormState } from "@/lib/action-state";
import { CURRENCIES, CURRENCY_CODES } from "@/lib/currencies";
import { useSaveFeedback } from "./use-save-feedback";

const initialState: FormState = {};

const currencyItems = CURRENCY_CODES.map((code) => ({
  value: code,
  label: CURRENCIES[code].label,
}));

export type DocumentSettingsValues = {
  currency: string;
  taxLabel: string;
  defaultTaxRate: string;
  invoicePrefix: string;
  quotePrefix: string;
  paymentTermsDays: number;
  quoteValidityDays: number;
  documentFooter: string | null;
  autoInvoiceReminders: boolean;
};

export function DocumentSettingsForm({
  values,
}: {
  values: DocumentSettingsValues;
}) {
  const [state, formAction, isPending] = useActionState(
    updateDocumentSettings,
    initialState,
  );
  useSaveFeedback(state, "Document settings saved");
  const error = (field: string) => state.errors?.[field]?.[0];

  const [invoicePrefix, setInvoicePrefix] = useState(values.invoicePrefix);
  const [quotePrefix, setQuotePrefix] = useState(values.quotePrefix);
  const year = new Date().getFullYear();

  return (
    <form action={formAction} className="space-y-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="currency">Currency</Label>
          <Select
            name="currency"
            defaultValue={values.currency}
            items={currencyItems}
          >
            <SelectTrigger id="currency" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {currencyItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Used for new quotes, invoices and online payments.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <FormField
            id="taxLabel"
            label="Tax name"
            defaultValue={values.taxLabel}
            error={error("taxLabel")}
          />
          <FormField
            id="defaultTaxRate"
            label="Default rate (%)"
            type="number"
            min={0}
            max={100}
            step="0.01"
            defaultValue={Number(values.defaultTaxRate)}
            error={error("defaultTaxRate")}
          />
        </div>
        <FormField
          id="invoicePrefix"
          label="Invoice prefix"
          value={invoicePrefix}
          onChange={(event) =>
            setInvoicePrefix(event.target.value.toUpperCase())
          }
          hint={`Numbers look like ${invoicePrefix || "INV"}-${year}-0001.`}
          error={error("invoicePrefix")}
        />
        <FormField
          id="quotePrefix"
          label="Quote prefix"
          value={quotePrefix}
          onChange={(event) => setQuotePrefix(event.target.value.toUpperCase())}
          hint={`Numbers look like ${quotePrefix || "Q"}-${year}-0001.`}
          error={error("quotePrefix")}
        />
        <FormField
          id="paymentTermsDays"
          label="Payment terms (days)"
          type="number"
          min={0}
          max={365}
          hint="New invoices fall due this many days after issue."
          defaultValue={values.paymentTermsDays}
          error={error("paymentTermsDays")}
        />
        <FormField
          id="quoteValidityDays"
          label="Quotes valid for (days)"
          type="number"
          min={1}
          max={365}
          defaultValue={values.quoteValidityDays}
          error={error("quoteValidityDays")}
        />
        <TextareaField
          id="documentFooter"
          label="Terms & payment details"
          rows={4}
          placeholder={
            "Bank: …  IFSC: …\nUPI: business@bank\nPayment due within 14 days."
          }
          hint="Printed at the foot of every quote and invoice."
          defaultValue={values.documentFooter ?? ""}
          error={error("documentFooter")}
          className="sm:col-span-2"
        />
        <SwitchField
          id="autoInvoiceReminders"
          label="Automatic payment reminders"
          hint="Emails customers 3 days before an invoice is due, on the day, then weekly while it's overdue (up to 5)."
          defaultChecked={values.autoInvoiceReminders}
          className="sm:col-span-2"
        />
      </div>

      <Button type="submit" disabled={isPending}>
        {isPending ? "Saving…" : "Save document settings"}
      </Button>
    </form>
  );
}
