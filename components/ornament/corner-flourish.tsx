import { cn } from "@/lib/utils";

type Corner = "top-left" | "top-right" | "bottom-left" | "bottom-right";

const cornerClass: Record<Corner, string> = {
  "top-left": "top-2 left-2",
  "top-right": "top-2 right-2 -scale-x-100",
  "bottom-left": "bottom-2 left-2 -scale-y-100",
  "bottom-right": "right-2 bottom-2 -scale-100",
};

/** A single corner scroll; absolutely positioned inside a `relative` parent. */
export function CornerFlourish({
  corner,
  className,
}: {
  corner: Corner;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      className={cn(
        "absolute size-10 text-ornament pointer-events-none sm:size-12",
        cornerClass[corner],
        className,
      )}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M2 46V18C2 9 9 2 18 2h28" strokeWidth="1" />
      <path d="M7 38V20C7 12.8 12.8 7 20 7h18" strokeWidth="0.6" />
      <path
        d="M13 30c0-9 5-15 13-15 4.5 0 5 6.5.5 6.5-3 0-3.2-3.4-.8-3.4"
        strokeWidth="0.9"
      />
      <path
        d="M26 15c5-5 11-6 15-4-4 4-10 5-15 4Z"
        fill="currentColor"
        fillOpacity="0.3"
        strokeWidth="0.6"
      />
      <circle cx="2" cy="2" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** All four corners at once. */
export function CornerFrame({ className }: { className?: string }) {
  return (
    <>
      <CornerFlourish corner="top-left" className={className} />
      <CornerFlourish corner="top-right" className={className} />
      <CornerFlourish corner="bottom-left" className={className} />
      <CornerFlourish corner="bottom-right" className={className} />
    </>
  );
}
