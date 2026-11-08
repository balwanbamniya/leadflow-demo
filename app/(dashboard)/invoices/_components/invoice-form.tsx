"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import {
  createInvoice,
  type InvoiceFormState,
  updateInvoice,
} from "@/actions/invoices";
import { CustomerSelect } from "@/components/document/customer-select";
import {
  type CatalogItem,
  LineItemsEditor,
  TotalsEditor,
  useLineItems,
} from "@/components/document/line-items-editor";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useKeepValuesSubmit } from "@/lib/use-keep-values-submit";

const initialState: InvoiceFormState = {};

export function InvoiceForm({
  customers,
  catalog,
  currency,
  taxLabel,
  defaultDueDate,
  initialCustomerId,
  initialItems,
  initialTaxRate,
  initialNotes,
  invoiceId,
}: {
  /** Editing an existing draft rather than creating one. */
  invoiceId?: string;
  customers: { id: string; name: string }[];
  catalog: CatalogItem[];
  currency: string;
  taxLabel: string;
  /** "yyyy-MM-dd" from the payment-terms setting. */
  defaultDueDate: string;
  initialCustomerId?: string;
  initialItems?: { description: string; quantity: number; unitPrice: number }[];
  initialTaxRate?: number;
  initialNotes?: string;
}) {
  const router = useRouter();
  const lineItems = useLineItems(initialItems, initialTaxRate);
  const [state, formAction, isPending] = useActionState(
    invoiceId ? updateInvoice : createInvoice,
    initialState,
  );
  const keepValuesSubmit = useKeepValuesSubmit(formAction);

  useEffect(() => {
    if (state.ok && state.invoiceId) {
      router.push(`/invoices/${state.invoiceId}`);
    }
  }, [state.ok, state.invoiceId, router]);

  return (
    <form onSubmit={keepValuesSubmit}>
      {invoiceId && <input type="hidden" name="id" value={invoiceId} />}
      <Card variant="document">
        <CardContent className="space-y-10">
          {state.errors?.form && (
            <p role="alert" className="text-sm text-destructive">
              {state.errors.form[0]}
            </p>
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <CustomerSelect
              customers={customers}
              defaultValue={initialCustomerId}
              error={state.errors?.customerId?.[0]}
            />
            <FormField
              id="dueDate"
              label="Due date"
              type="date"
              defaultValue={defaultDueDate}
            />
          </div>

          <LineItemsEditor
            lineItems={lineItems}
            error={state.errors?.items?.[0]}
            currency={currency}
            catalog={catalog}
          />

          <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
            <div className="w-full max-w-md space-y-2">
              <Label htmlFor="notes">Notes</Label>
              <Textarea
                id="notes"
                name="notes"
                rows={4}
                defaultValue={initialNotes}
              />
            </div>
            <TotalsEditor
              lineItems={lineItems}
              currency={currency}
              taxLabel={taxLabel}
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-6 border-t border-hairline">
            <Button
              type="submit"
              name="intent"
              value="draft"
              variant="outline"
              size="lg"
              disabled={isPending}
            >
              {isPending
                ? "Saving…"
                : invoiceId
                  ? "Save draft"
                  : "Save as draft"}
            </Button>
            <Button
              type="submit"
              name="intent"
              value="send"
              size="lg"
              disabled={isPending}
            >
              {isPending ? "Sending…" : "Save & send"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
