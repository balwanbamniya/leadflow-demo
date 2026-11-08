import { cn } from "@/lib/utils";

/**
 * The coup de fouet — a long S-curve that snaps into a tight spiral.
 * Used as a heading terminal and as a sweeping hero accent.
 */
export function Whiplash({
  className,
  strokeWidth = 1.25,
}: {
  className?: string;
  strokeWidth?: number;
}) {
  return (
    <svg
      viewBox="0 0 220 28"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      className={cn("text-ornament", className)}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M2 22C38 22 58 5 98 6c40 1 50 19 82 17 18-1 26-10 21-16-4-5-12-3-12 3 0 4 5 5 7 2" />
      <path d="M60 15c8-6 18-8 26-6" strokeWidth={strokeWidth * 0.6} />
      <path
        d="M128 19c-6-2-9-6-8-10 3 2 6 6 8 10Z"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  );
}
