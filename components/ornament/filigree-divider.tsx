import { cn } from "@/lib/utils";

const ruleClass =
  "h-px flex-1 bg-gradient-to-r from-transparent via-border to-border";

function Scroll({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 44 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      strokeLinecap="round"
      className={cn("h-4 w-9 shrink-0", flip && "-scale-x-100")}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M0 10h14c6 0 9-6 15-6 5 0 6 7 1 7-3 0-3-3-1-3" />
      <path d="M14 10c6 0 9 6 15 6 4 0 7-2 9-6" />
      <path
        d="M38 10c1.5-1.4 3.5-1.4 5 0-1.5 1.4-3.5 1.4-5 0Z"
        fill="currentColor"
      />
    </svg>
  );
}

function Rosette() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="0.9"
      className="size-4 shrink-0"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="10" cy="10" r="2" fill="currentColor" />
      <path d="M10 1.5c2 2.6 2 5 0 6.5-2-1.5-2-3.9 0-6.5ZM10 18.5c2-2.6 2-5 0-6.5-2 1.5-2 3.9 0 6.5ZM1.5 10c2.6-2 5-2 6.5 0-1.5 2-3.9 2-6.5 0ZM18.5 10c-2.6-2-5-2-6.5 0 1.5 2 3.9 2 6.5 0Z" />
    </svg>
  );
}

/**
 * Symmetric filigree section divider: hairlines feeding mirrored scrolls
 * around a central rosette, or around a short italic label.
 */
export function FiligreeDivider({
  label,
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn("flex items-center gap-2 text-ornament", className)}
    >
      <span className={ruleClass} />
      <Scroll flip />
      {label ? (
        <span className="px-1 font-nouveau text-sm italic text-muted-foreground">
          {label}
        </span>
      ) : (
        <Rosette />
      )}
      <Scroll />
      <span className={cn(ruleClass, "-scale-x-100")} />
    </div>
  );
}
