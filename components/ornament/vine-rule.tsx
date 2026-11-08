import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * A repeating vine — undulating stem with alternating leaves — tiled with an
 * SVG pattern so it stretches to any length without distortion.
 */
export function VineRule({
  orientation = "horizontal",
  className,
}: {
  orientation?: "horizontal" | "vertical";
  className?: string;
}) {
  const id = useId();
  const vertical = orientation === "vertical";

  return (
    <svg
      className={cn(
        "text-ornament",
        vertical ? "h-full w-4" : "h-4 w-full",
        className,
      )}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern
          id={id}
          width="48"
          height="16"
          patternUnits="userSpaceOnUse"
          patternTransform={
            vertical ? "rotate(90) translate(0 -16)" : undefined
          }
        >
          <g
            fill="none"
            stroke="currentColor"
            strokeWidth="0.9"
            strokeLinecap="round"
          >
            <path d="M0 8c6-5 18-5 24 0s18 5 24 0" />
            <path
              d="M12 4.6c-1-2.6-3.6-3.8-6-3.2 1 2.4 3.4 3.6 6 3.2Z"
              fill="currentColor"
              fillOpacity="0.35"
            />
            <path
              d="M36 11.4c1 2.6 3.6 3.8 6 3.2-1-2.4-3.4-3.6-6-3.2Z"
              fill="currentColor"
              fillOpacity="0.35"
            />
            <path d="M20 6.6c.6-1.6 2-2.4 3.4-2.2" />
            <path d="M28 9.4c-.6 1.6-2 2.4-3.4 2.2" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
