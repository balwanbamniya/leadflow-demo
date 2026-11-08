"use client";

import { PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { SectionHeading } from "@/components/section-heading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CalculationMatrix } from "./calculation-matrix";

export type EditableLineItem = {
  key: string;
  description: string;
  quantity: number;
  unitPrice: number;
};

type SeedItem = Omit<EditableLineItem, "key">;

export type CatalogItem = {
  id: string;
  name: string;
  priceFrom: string | null;
};

const isBlank = (item: EditableLineItem) =>
  !item.description.trim() && item.unitPrice === 0;

let nextKey = 0;
function newLineItem(seed?: SeedItem): EditableLineItem {
  nextKey += 1;
  return {
    key: `item-${nextKey}`,
    description: "",
    quantity: 1,
    unitPrice: 0,
    ...seed,
  };
}

/** Line-item state plus derived subtotal, tax and total. */
export function useLineItems(initialItems?: SeedItem[], initialTaxRate = 0) {
  const [items, setItems] = useState<EditableLineItem[]>(() =>
    initialItems && initialItems.length > 0
      ? initialItems.map((item) => newLineItem(item))
      : [newLineItem()],
  );
  const [taxRate, setTaxRate] = useState(initialTaxRate);

  const subtotal = items.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice,
    0,
  );
  const tax = Math.round(subtotal * (taxRate / 100) * 100) / 100;

  return {
    items,
    taxRate,
    setTaxRate,
    subtotal,
    tax,
    total: subtotal + tax,
    /** Appends a row; a seeded row replaces the form's untouched starter row. */
    add: (seed?: SeedItem) =>
      setItems((current) =>
        seed && current.length === 1 && isBlank(current[0])
          ? [newLineItem(seed)]
          : [...current, newLineItem(seed)],
      ),
    remove: (index: number) =>
      setItems((current) => current.filter((_, i) => i !== index)),
    update: (index: number, patch: Partial<EditableLineItem>) =>
      setItems((current) =>
        current.map((item, i) => (i === index ? { ...item, ...patch } : item)),
      ),
  };
}

type LineItemsState = ReturnType<typeof useLineItems>;

const rowGrid =
  "grid grid-cols-[1.75rem_1fr_4.5rem_6.5rem_2rem] items-center gap-2 sm:grid-cols-[2rem_1fr_5rem_8rem_7rem_2rem]";

/** Editable, numbered line items; serialises itself into a hidden `items` field. */
export function LineItemsEditor({
  lineItems,
  error,
  currency = "INR",
  catalog = [],
}: {
  lineItems: LineItemsState;
  error?: string;
  currency?: string;
  /** Active services offered as one-click line items. */
  catalog?: CatalogItem[];
}) {
  const { items, add, update, remove } = lineItems;

  return (
    <section aria-labelledby="line-items-heading" className="space-y-3">
      <input type="hidden" name="items" value={JSON.stringify(items)} />
      <SectionHeading
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {catalog.length > 0 && (
              <NativeSelect
                aria-label="Add a service from the catalog"
                size="sm"
                value=""
                onChange={(event) => {
                  const service = catalog.find(
                    (entry) => entry.id === event.target.value,
                  );
                  if (service) {
                    add({
                      description: service.name,
                      quantity: 1,
                      unitPrice: Number(service.priceFrom ?? 0),
                    });
                  }
                }}
              >
                <NativeSelectOption value="">Add a service…</NativeSelectOption>
                {catalog.map((service) => (
                  <NativeSelectOption key={service.id} value={service.id}>
                    {service.name}
                    {service.priceFrom
                      ? ` — ${formatMoney(service.priceFrom, currency)}`
                      : ""}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => add()}
            >
              <PlusIcon aria-hidden="true" />
              Add item
            </Button>
          </div>
        }
      >
        <span id="line-items-heading">Line items</span>
      </SectionHeading>

      <div
        className={cn(rowGrid, "pb-2 border-b border-foreground/75")}
        aria-hidden="true"
      >
        <span className="eyebrow text-muted-foreground">№</span>
        <span className="eyebrow text-muted-foreground">Description</span>
        <span className="eyebrow text-right text-muted-foreground">Qty</span>
        <span className="eyebrow text-right text-muted-foreground">
          Unit price
        </span>
        <span className="hidden eyebrow text-right text-muted-foreground sm:block">
          Amount
        </span>
        <span />
      </div>

      <ol className="space-y-2">
        {items.map((item, index) => (
          <li key={item.key} className={rowGrid}>
            <span className="font-nouveau text-sm italic text-muted-foreground">
              {String(index + 1).padStart(2, "0")}
            </span>
            <Input
              aria-label={`Item ${index + 1} description`}
              value={item.description}
              onChange={(e) => update(index, { description: e.target.value })}
              placeholder="Description"
            />
            <Input
              aria-label={`Item ${index + 1} quantity`}
              type="number"
              min={1}
              value={item.quantity}
              onChange={(e) =>
                update(index, { quantity: Number(e.target.value) || 1 })
              }
              className="text-right tabular"
            />
            <Input
              aria-label={`Item ${index + 1} unit price`}
              type="number"
              min={0}
              step="0.01"
              value={item.unitPrice}
              onChange={(e) =>
                update(index, { unitPrice: Number(e.target.value) || 0 })
              }
              className="text-right tabular"
            />
            <span className="hidden text-right text-sm font-medium tabular sm:block">
              {formatMoney(item.quantity * item.unitPrice, currency)}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove item ${index + 1}`}
              disabled={items.length === 1}
              onClick={() => remove(index)}
            >
              <XIcon aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ol>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </section>
  );
}

/** Tax-rate input above a live calculation matrix. */
export function TotalsEditor({
  lineItems,
  currency = "INR",
  taxLabel = "Tax",
}: {
  lineItems: LineItemsState;
  currency?: string;
  taxLabel?: string;
}) {
  return (
    <div className="space-y-4 sm:w-80">
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="taxRate">{taxLabel} rate (%)</Label>
        <Input
          id="taxRate"
          name="taxRate"
          type="number"
          min={0}
          step="0.01"
          value={lineItems.taxRate}
          onChange={(e) => lineItems.setTaxRate(Number(e.target.value) || 0)}
          className="w-24 text-right tabular"
        />
      </div>
      <CalculationMatrix
        subtotal={lineItems.subtotal}
        tax={lineItems.tax}
        total={lineItems.total}
        currency={currency}
        taxLabel={taxLabel}
      />
    </div>
  );
}
