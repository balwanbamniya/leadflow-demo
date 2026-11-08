import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeBase = [
  "group/badge inline-flex w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden",
  "h-6 px-2",
  "text-[0.6875rem] font-semibold tracking-[0.08em] whitespace-nowrap uppercase",
  "rounded-sm border border-transparent transition-all",
  "[&>svg]:pointer-events-none [&>svg]:size-3!",
  "has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5",
  "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
];

/** Tone chips carry a small lozenge "seed" before the label. */
const seed =
  "before:size-1.5 before:shrink-0 before:rotate-45 before:bg-current before:content-['']";

const badgeVariants = cva(badgeBase, {
  variants: {
    variant: {
      default: "bg-primary text-primary-foreground [a]:hover:bg-primary/85",
      secondary:
        "bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80",
      outline: "border-border text-foreground [a]:hover:bg-accent",
      ghost: "text-muted-foreground hover:bg-accent",
      link: "text-link underline-offset-4 hover:underline",
      neutral: cn(seed, "border-border bg-muted text-muted-foreground"),
      ice: cn(seed, "border-primary/15 bg-accent text-accent-foreground"),
      info: cn(seed, "border-info/25 bg-info/10 text-info"),
      cobalt: cn(
        seed,
        "bg-primary text-primary-foreground before:bg-primary-foreground/70",
      ),
      prussian: cn(
        seed,
        "bg-foreground text-background before:bg-background/70",
      ),
      success: cn(seed, "border-success/25 bg-success/10 text-success"),
      warning: cn(seed, "border-warning/25 bg-warning/10 text-warning"),
      destructive: cn(
        seed,
        "border-destructive/25 bg-destructive/10 text-destructive",
      ),
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>["variant"]>;

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props,
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  });
}

export { Badge, badgeVariants, type BadgeVariant };
