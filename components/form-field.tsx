import type { ComponentProps, ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type FieldChrome = {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
};

/** The hint or error line under a field; `messageId` wires it to the control. */
function FieldMessage({
  id,
  hint,
  error,
}: Pick<FieldChrome, "id" | "hint" | "error">) {
  if (!error && !hint) return null;
  return (
    <p
      id={`${id}-message`}
      className={cn(
        "text-xs",
        error ? "text-destructive" : "text-muted-foreground",
      )}
    >
      {error ?? hint}
    </p>
  );
}

function describedBy({
  id,
  hint,
  error,
}: Pick<FieldChrome, "id" | "hint" | "error">) {
  return error || hint ? `${id}-message` : undefined;
}

/** Label + Input pair; every other prop goes to the input. */
export function FormField({
  id,
  label,
  hint,
  error,
  className,
  ...inputProps
}: ComponentProps<typeof Input> & FieldChrome) {
  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy({ id, hint, error })}
        {...inputProps}
      />
      <FieldMessage id={id} hint={hint} error={error} />
    </div>
  );
}

/** Label + Textarea pair with the same hint/error treatment as FormField. */
export function TextareaField({
  id,
  label,
  hint,
  error,
  className,
  ...textareaProps
}: ComponentProps<typeof Textarea> & FieldChrome) {
  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={id}>{label}</Label>
      <Textarea
        id={id}
        name={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy({ id, hint, error })}
        {...textareaProps}
      />
      <FieldMessage id={id} hint={hint} error={error} />
    </div>
  );
}

/** A labelled on/off setting; submits "on" under `id` when checked. */
export function SwitchField({
  id,
  label,
  hint,
  defaultChecked,
  className,
}: {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  defaultChecked?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-4", className)}>
      <div className="space-y-1">
        <Label htmlFor={id}>{label}</Label>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <Switch id={id} name={id} defaultChecked={defaultChecked} />
    </div>
  );
}
