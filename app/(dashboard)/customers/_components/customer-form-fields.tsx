import { FormField } from "@/components/form-field";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function CustomerFormFields({
  errors,
  defaultValues,
}: {
  errors?: Record<string, string[]>;
  defaultValues?: {
    name?: string;
    email?: string;
    phone?: string | null;
    company?: string | null;
    address?: string | null;
    notes?: string | null;
  };
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField
        id="name"
        label="Name"
        required
        defaultValue={defaultValues?.name}
        error={errors?.name?.[0]}
        className="sm:col-span-2"
      />
      <FormField
        id="email"
        label="Email"
        type="email"
        required
        defaultValue={defaultValues?.email}
        error={errors?.email?.[0]}
        className="sm:col-span-2"
      />
      <FormField
        id="phone"
        label="Phone"
        type="tel"
        defaultValue={defaultValues?.phone ?? ""}
      />
      <FormField
        id="company"
        label="Company"
        defaultValue={defaultValues?.company ?? ""}
      />
      <FormField
        id="address"
        label="Address"
        defaultValue={defaultValues?.address ?? ""}
        className="sm:col-span-2"
      />
      <div className="space-y-2 sm:col-span-2">
        <Label htmlFor="notes">Notes</Label>
        <Textarea
          id="notes"
          name="notes"
          rows={3}
          defaultValue={defaultValues?.notes ?? ""}
        />
      </div>
    </div>
  );
}
