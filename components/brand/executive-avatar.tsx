import { cva, type VariantProps } from "class-variance-authority";
import { Halo } from "@/components/ornament/halo";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

const frameVariants = cva(
  "relative isolate inline-flex shrink-0 items-center justify-center",
  {
    variants: {
      size: {
        sm: "size-10",
        md: "size-14",
        lg: "size-28",
      },
    },
    defaultVariants: { size: "sm" },
  },
);

const portalClass = "size-[72%] overflow-hidden ring-1 ring-ornament/60";

const initialsClass = "relative font-bold tracking-tight";

/** Line-art executive bust shown behind the initials on large avatars. */
function ExecutiveBust({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 80 96"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("absolute inset-x-0 bottom-0 text-ornament", className)}
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M40 18c-9 0-15 7-15 17 0 11 6 20 15 20s15-9 15-20c0-10-6-17-15-17Z"
        strokeWidth="1.2"
      />
      <path d="M26 30c4-6 10-8 14-8 7 0 12 3 15 9" strokeWidth="0.8" />
      <path d="M34 56v6l6 8 6-8v-6" strokeWidth="1" />
      <path
        d="M8 96c2-18 10-26 26-32l6 32 6-32c16 6 24 14 26 32"
        strokeWidth="1.2"
      />
      <path
        d="M40 70l-3 6 3 20 3-20Z"
        fill="currentColor"
        fillOpacity="0.35"
        strokeWidth="0.8"
      />
      <path d="M22 72c4 4 6 10 6 24M58 72c-4 4-6 10-6 24" strokeWidth="0.6" />
    </svg>
  );
}

/**
 * The person in the shell: their photo (or initials) set in an arched
 * keyhole portal over a radiant halo.
 */
export function ExecutiveAvatar({
  name,
  image,
  size = "sm",
  className,
}: {
  name: string;
  image?: string | null;
} & VariantProps<typeof frameVariants> & { className?: string }) {
  const large = size === "lg";

  return (
    <span className={cn(frameVariants({ size }), className)}>
      <Halo className="absolute inset-0 -z-10 size-full opacity-70" />
      <Avatar shape="arch" className={portalClass}>
        {image && <AvatarImage src={image} alt={name} />}
        <AvatarFallback
          className={cn(initialsClass, large ? "text-2xl" : "text-xs")}
        >
          {large && <ExecutiveBust className="opacity-40" />}
          <span className="relative">{initials(name)}</span>
        </AvatarFallback>
      </Avatar>
    </span>
  );
}
