import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";
import { CornerFrame } from "@/components/ornament/corner-flourish";
import { cn } from "@/lib/utils";

const cardBase = [
  "group/card relative flex flex-col gap-(--card-spacing) overflow-hidden",
  "py-(--card-spacing) [--card-spacing:--spacing(5)] data-[size=sm]:[--card-spacing:--spacing(3.5)]",
  "text-sm text-card-foreground",
  "has-data-[slot=card-footer]:pb-0 has-[>img:first-child]:pt-0 data-[size=sm]:has-data-[slot=card-footer]:pb-0",
];

/**
 * default  — crisp white panel on a hairline
 * arched   — Secession arch silhouette with an inset hairline arch
 * framed   — corner flourishes, for feature and summary panels
 * document — engraved paper for invoices and quotes
 */
const cardVariants = cva(cardBase, {
  variants: {
    variant: {
      default: "rounded-lg bg-card ring-1 ring-border/70",
      arched: [
        "arch-soft rounded-b-lg pt-[calc(var(--card-spacing)+1.75rem)]",
        "bg-card ring-1 ring-border/70",
        "before:pointer-events-none before:absolute before:inset-1.5 before:arch-soft before:rounded-b-md before:border before:border-hairline before:content-['']",
      ],
      framed:
        "rounded-sm bg-card ring-1 ring-border/70 [--card-spacing:--spacing(8)]",
      document: [
        "rounded-sm [--card-spacing:--spacing(8)] sm:[--card-spacing:--spacing(12)]",
        "paper ring-1 ring-border/70 shadow-[0_32px_64px_-40px_color-mix(in_oklch,var(--foreground)_45%,transparent)]",
      ],
    },
  },
  defaultVariants: { variant: "default" },
});

function Card({
  className,
  size = "default",
  variant = "default",
  children,
  ...props
}: React.ComponentProps<"div"> &
  VariantProps<typeof cardVariants> & { size?: "default" | "sm" }) {
  const ornamented = variant === "framed" || variant === "document";

  return (
    <div
      data-slot="card"
      data-size={size}
      data-variant={variant}
      className={cn(cardVariants({ variant }), className)}
      {...props}
    >
      {ornamented && <CornerFrame />}
      {children}
    </div>
  );
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "group/card-header @container/card-header grid auto-rows-min items-start gap-1 px-(--card-spacing) has-data-[slot=card-action]:grid-cols-[1fr_auto] has-data-[slot=card-description]:grid-rows-[auto_auto] [.border-b]:pb-(--card-spacing)",
        className,
      )}
      {...props}
    />
  );
}

function CardEyebrow({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-eyebrow"
      className={cn("eyebrow text-muted-foreground", className)}
      {...props}
    />
  );
}

function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-title"
      className={cn(
        "font-heading text-base leading-snug font-semibold tracking-tight group-data-[size=sm]/card:text-sm",
        className,
      )}
      {...props}
    />
  );
}

function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "col-start-2 row-span-2 row-start-1 self-start justify-self-end",
        className,
      )}
      {...props}
    />
  );
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-content"
      className={cn("px-(--card-spacing)", className)}
      {...props}
    />
  );
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        "flex items-center p-(--card-spacing) border-t border-hairline bg-muted/40",
        className,
      )}
      {...props}
    />
  );
}

export {
  Card,
  CardHeader,
  CardEyebrow,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
  cardVariants,
};
