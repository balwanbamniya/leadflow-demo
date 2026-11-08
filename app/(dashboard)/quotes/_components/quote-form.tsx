"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import {
  createQuote,
  type QuoteFormState,
  updateQuote,
} from "@/actions/quotes";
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

const initialState: QuoteFormState = {};

export function QuoteForm({
  customers,
  catalog,
  currency,
  taxLabel,
  defaultTaxRate,
  defaultValidUntil,
  quoteId,
  initialCustomerId,
  initialItems,
  initialNotes,
}: {
  /** Editing an existing draft rather than creating one. */
  quoteId?: string;
  initialCustomerId?: string;
  initialItems?: { description: string; quantity: number; unitPrice: number }[];
  initialNotes?: string;
  customers: { id: string; name: string }[];
  catalog: CatalogItem[];
  currency: string;
  taxLabel: string;
  defaultTaxRate: number;
  /** "yyyy-MM-dd" from the quote-validity setting. */
  defaultValidUntil: string;
}) {
  const router = useRouter();
  const lineItems = useLineItems(initialItems, defaultTaxRate);
  const [state, formAction, isPending] = useActionState(
    quoteId ? updateQuote : createQuote,
    initialState,
  );
  const keepValuesSubmit = useKeepValuesSubmit(formAction);

  useEffect(() => {
    if (state.ok && state.quoteId) {
      router.push(`/quotes/${state.quoteId}`);
    }
  }, [state.ok, state.quoteId, router]);

  return (
    <form onSubmit={keepValuesSubmit}>
      {quoteId && <input type="hidden" name="id" value={quoteId} />}
      <Card variant="document">
        <CardContent className="space-y-10">
          <div className="grid gap-5 sm:grid-cols-2">
            <CustomerSelect
              customers={customers}
              defaultValue={initialCustomerId}
              error={state.errors?.customerId?.[0] ?? state.errors?.id?.[0]}
            />
            <FormField
              id="validUntil"
              label="Valid until"
              type="date"
              defaultValue={defaultValidUntil}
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
            {quoteId ? (
              <Button type="submit" size="lg" disabled={isPending}>
                {isPending ? "Saving…" : "Save changes"}
              </Button>
            ) : (
              <>
                <Button
                  type="submit"
                  name="intent"
                  value="draft"
                  variant="outline"
                  size="lg"
                  disabled={isPending}
                >
                  {isPending ? "Saving…" : "Save as draft"}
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
              </>
            )}
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
