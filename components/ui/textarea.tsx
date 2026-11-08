import type * as React from "react";
import { fieldClass } from "@/components/ui/input";
import { cn } from "@/lib/utils";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-20",
        fieldClass,
        "py-2.5",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
