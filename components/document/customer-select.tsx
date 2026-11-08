"use client";

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/** Customer picker shared by the quote and invoice forms. */
export function CustomerSelect({
  customers,
  defaultValue,
  error,
}: {
  customers: { id: string; name: string }[];
  defaultValue?: string;
  error?: string;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor="customerId">Customer</Label>
      <Select
        name="customerId"
        defaultValue={defaultValue}
        items={customers.map((c) => ({ value: c.id, label: c.name }))}
      >
        <SelectTrigger
          id="customerId"
          className="w-full"
          aria-invalid={error ? true : undefined}
        >
          <SelectValue placeholder="Select a customer" />
        </SelectTrigger>
        <SelectContent>
          {customers.map((customer) => (
            <SelectItem key={customer.id} value={customer.id}>
              {customer.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
