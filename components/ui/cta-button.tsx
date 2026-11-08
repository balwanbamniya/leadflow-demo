import { ArrowRightIcon } from "lucide-react";
import type * as React from "react";
import { Button } from "@/components/ui/button";

const arrowClass =
  "transition-transform duration-300 group-hover/button:translate-x-1 group-focus-visible/button:translate-x-1";

/** High-contrast cobalt call to action with a directional arrow. */
function CtaButton({
  children,
  size = "xl",
  ...props
}: Omit<React.ComponentProps<typeof Button>, "variant">) {
  return (
    <Button variant="cta" size={size} {...props}>
      {children}
      <ArrowRightIcon
        data-icon="inline-end"
        className={arrowClass}
        aria-hidden="true"
      />
    </Button>
  );
}

export { CtaButton };
