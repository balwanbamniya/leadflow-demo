import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonBase = [
  "group/button inline-flex shrink-0 items-center justify-center",
  "border border-transparent bg-clip-padding",
  "text-sm font-medium whitespace-nowrap",
  "rounded-lg outline-none select-none transition-all",
  "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35",
  "active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50",
  "aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
];

const buttonVariants = cva(buttonBase, {
  variants: {
    variant: {
      default:
        "bg-primary text-primary-foreground shadow-[inset_0_-1px_0_oklch(0_0_0/0.18)] hover:bg-primary/90",
      cta: [
        "text-xs font-semibold tracking-[0.14em] uppercase",
        "bg-primary text-primary-foreground shadow-[0_14px_28px_-16px_var(--primary)]",
        "hover:bg-primary/92 hover:shadow-[0_18px_32px_-14px_var(--primary)]",
      ],
      outline:
        "border-border bg-card text-foreground hover:border-foreground/30 hover:bg-accent hover:text-accent-foreground aria-expanded:bg-accent",
      secondary:
        "bg-secondary text-secondary-foreground hover:bg-secondary/70 aria-expanded:bg-secondary",
      ghost:
        "hover:bg-accent hover:text-accent-foreground aria-expanded:bg-accent aria-expanded:text-accent-foreground",
      destructive:
        "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20",
      link: "text-link underline-offset-4 hover:underline",
    },
    size: {
      default:
        "h-9 gap-1.5 px-3.5 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
      xs: "h-6 gap-1 rounded-sm px-2 text-xs has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
      sm: "h-8 gap-1 rounded-md px-3 text-[0.8125rem] has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5 [&_svg:not([class*='size-'])]:size-3.5",
      lg: "h-10 gap-2 px-4 has-data-[icon=inline-end]:pr-3.5 has-data-[icon=inline-start]:pl-3.5",
      xl: "h-12 gap-3 px-6 has-data-[icon=inline-end]:pr-5",
      icon: "size-9",
      "icon-xs": "size-6 rounded-sm [&_svg:not([class*='size-'])]:size-3",
      "icon-sm": "size-8 rounded-md",
      "icon-lg": "size-10",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "default",
  },
});

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
