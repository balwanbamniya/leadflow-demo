import { Input as InputPrimitive } from "@base-ui/react/input";
import type * as React from "react";
import { cn } from "@/lib/utils";

/** Shared by Input and Textarea: white field, hairline edge, cobalt focus. */
export const fieldClass = [
  "w-full min-w-0 px-3",
  "text-base md:text-sm placeholder:text-muted-foreground",
  "rounded-md border border-input bg-card outline-none transition-colors dark:bg-background/40",
  "hover:border-foreground/30",
  "focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/20",
  "disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60",
  "aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/15",
].join(" ");

const fileClass =
  "file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(fieldClass, "h-10 py-1", fileClass, className)}
      {...props}
    />
  );
}

export { Input };
