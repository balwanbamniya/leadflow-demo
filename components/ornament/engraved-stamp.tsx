import { useId } from "react";
import { cn } from "@/lib/utils";

const leafPath = "M0-5c3 2 3 8 0 10-3-2-3-8 0-10Z";

/**
 * Circular authentication stamp: double rings, a legend set on a circular
 * path, a central status word and a faint ink-worn texture. Rotated a few
 * degrees like a hand-applied impression.
 */
export function EngravedStamp({
  status,
  legend = "LeadFlow · Authenticated",
  detail,
  className,
}: {
  status: string;
  legend?: string;
  detail?: string;
  className?: string;
}) {
  const id = useId();
  const ringId = `${id}-ring`;
  const lowerId = `${id}-lower`;
  const inkId = `${id}-ink`;

  return (
    <svg
      viewBox="0 0 200 200"
      role="img"
      aria-label={`${status} — ${legend}${detail ? `, ${detail}` : ""}`}
      className={cn(
        "-rotate-8 text-primary mix-blend-multiply dark:text-link dark:mix-blend-screen",
        className,
      )}
    >
      <defs>
        <path
          id={ringId}
          d="M100 100m-74 0a74 74 0 1 1 148 0a74 74 0 1 1-148 0"
        />
        <path id={lowerId} d="M20 100a80 80 0 0 0 160 0" />
        <filter id={inkId}>
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.9"
            numOctaves="2"
            seed="7"
            result="noise"
          />
          <feColorMatrix
            in="noise"
            type="matrix"
            values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1.6 1.25"
            result="speckle"
          />
          <feComposite in="SourceGraphic" in2="speckle" operator="in" />
        </filter>
      </defs>

      <g filter={`url(#${inkId})`} fill="none" stroke="currentColor">
        <circle cx="100" cy="100" r="94" strokeWidth="3" />
        <circle cx="100" cy="100" r="88" strokeWidth="0.8" />
        <circle cx="100" cy="100" r="60" strokeWidth="1.6" />
        <circle cx="100" cy="100" r="56" strokeWidth="0.6" />

        <text
          fill="currentColor"
          stroke="none"
          fontSize="10.5"
          fontWeight="700"
          letterSpacing="1.8"
          className="font-display uppercase"
        >
          <textPath href={`#${ringId}`} startOffset="25%" textAnchor="middle">
            {legend}
          </textPath>
        </text>

        <g fill="currentColor" stroke="none">
          <path d={leafPath} transform="translate(24 100) rotate(90)" />
          <path d={leafPath} transform="translate(176 100) rotate(90)" />
          <path
            d={leafPath}
            transform="translate(100 130) rotate(90) scale(0.8)"
          />
        </g>

        <path d="M66 84h68M66 118h68" strokeWidth="0.8" />
        <text
          x="100"
          y="108"
          textAnchor="middle"
          fill="currentColor"
          stroke="none"
          fontSize="22"
          fontWeight="800"
          letterSpacing="2"
          className="font-display uppercase"
        >
          {status}
        </text>
        {detail && (
          <text
            fill="currentColor"
            stroke="none"
            fontSize="8.5"
            letterSpacing="1.4"
            className="font-mono uppercase"
          >
            <textPath
              href={`#${lowerId}`}
              startOffset="50%"
              textAnchor="middle"
            >
              {detail}
            </textPath>
          </text>
        )}
        <path
          d={leafPath}
          transform="translate(100 72) rotate(90) scale(0.8)"
          fill="currentColor"
          stroke="none"
        />
      </g>
    </svg>
  );
}
