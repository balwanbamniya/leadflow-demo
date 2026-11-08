"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { markPaid, type RecordPaymentState } from "@/actions/invoices";
import { FormField, SwitchField, TextareaField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { useKeepValuesSubmit } from "@/lib/use-keep-values-submit";

const initialState: RecordPaymentState = {};

const methods = [
  { value: "upi", label: "UPI" },
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "card", label: "Card (POS)" },
  { value: "cash", label: "Cash" },
  { value: "cheque", label: "Cheque" },
  { value: "other", label: "Other" },
];

export function RecordPaymentForm({
  invoiceId,
  defaultAmount,
  today,
}: {
  invoiceId: string;
  /** The outstanding balance — also the most that can be recorded. */
  defaultAmount: string;
  /** Business-timezone date key, the default and latest "paid on". */
  today: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, formAction, isPending] = useActionState(markPaid, initialState);
  const keepValuesSubmit = useKeepValuesSubmit(formAction);

  useEffect(() => {
    if (state.ok) {
      toast.add({
        title: state.invoicePaid
          ? "Payment recorded — invoice paid in full"
          : "Part payment recorded",
        type: "success",
      });
      setOpen(false);
      router.refresh();
    }
  }, [state, router]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button>Record payment</Button>} />
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Record payment</DialogTitle>
        </DialogHeader>
        <form onSubmit={keepValuesSubmit} className="space-y-4">
          <input type="hidden" name="invoiceId" value={invoiceId} />
          {state.errors?.form && (
            <p role="alert" className="text-sm text-destructive">
              {state.errors.form[0]}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="amount"
              label="Amount"
              type="number"
              min={0.01}
              max={defaultAmount}
              step="0.01"
              defaultValue={defaultAmount}
              error={state.errors?.amount?.[0]}
            />
            <FormField
              id="paidOn"
              label="Paid on"
              type="date"
              max={today}
              defaultValue={today}
              error={state.errors?.paidOn?.[0]}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="method">Method</Label>
              <Select name="method" defaultValue="upi" items={methods}>
                <SelectTrigger id="method" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {methods.map((method) => (
                    <SelectItem key={method.value} value={method.value}>
                      {method.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {state.errors?.method && (
                <p className="text-xs text-destructive">
                  {state.errors.method[0]}
                </p>
              )}
            </div>
            <FormField
              id="reference"
              label="Reference (optional)"
              placeholder="UTR, cheque no.…"
              maxLength={80}
              error={state.errors?.reference?.[0]}
            />
          </div>
          <TextareaField
            id="note"
            label="Note (optional)"
            rows={2}
            error={state.errors?.note?.[0]}
          />
          <SwitchField
            id="sendReceipt"
            label="Email a receipt"
            hint="Sends the customer a receipt with a link to print it."
            defaultChecked
          />
          <DialogFooter>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Saving…" : "Record payment"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
