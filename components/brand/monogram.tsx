import { cn } from "@/lib/utils";

/**
 * LeadFlow emblem. A square-terminal Swiss "L" stands inside a Secession
 * portal arch; its stem rises into a whiplash tendril, and the two leaves it
 * throws off read as the crossbars of an "F".
 */
export function MonogramMark({
  className,
  title,
}: {
  className?: string;
  title?: string;
}) {
  return (
    <svg
      viewBox="0 0 64 80"
      className={cn("shrink-0", className)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <g fill="none" stroke="currentColor" strokeLinecap="round">
        <path d="M8 78V30a24 24 0 0 1 48 0v48" strokeWidth="2.6" />
        <path
          d="M13.5 78V31a18.5 18.5 0 0 1 37 0v47"
          strokeWidth="0.8"
          strokeOpacity="0.6"
        />
        <path d="M3 78h58" strokeWidth="2.6" />
        <path
          d="M23.5 34c0-8 6.5-12.5 13-10.5 6 2 6.5 9.5 1.5 10.5-3.6.7-4.8-3.2-2.2-4"
          strokeWidth="1.8"
          className="text-ornament"
        />
      </g>
      <g fill="currentColor">
        <path d="M20 34h7v29h17v7H20Z" />
        <path
          d="M27 41c6-5 14-4.5 18.5-.5-5 3.2-12 4-18.5.5Z"
          className="fill-ornament"
        />
        <path
          d="M27 51c4.5-3.4 10.5-3.2 14 0-3.8 2.4-9.2 2.8-14 0Z"
          className="fill-ornament"
        />
        <circle cx="32" cy="10.5" r="1.8" />
      </g>
    </svg>
  );
}

export function Monogram({
  variant = "lockup",
  className,
  markClassName,
}: {
  variant?: "mark" | "lockup";
  className?: string;
  markClassName?: string;
}) {
  if (variant === "mark") {
    return (
      <MonogramMark
        title="LeadFlow"
        className={cn("h-10 w-8", markClassName, className)}
      />
    );
  }

  return (
    <span className={cn("inline-flex items-end gap-2.5", className)}>
      <MonogramMark className={cn("h-9 w-7", markClassName)} />
      <span className="flex flex-col leading-none">
        <span className="font-display text-lg font-extrabold tracking-tight">
          LeadFlow
        </span>
        <span className="mt-1 font-nouveau text-[0.625rem] italic tracking-wide opacity-70">
          Est. MMXXVI
        </span>
      </span>
    </span>
  );
}
