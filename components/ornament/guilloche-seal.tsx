import { guillocheRings } from "@/lib/ornament/guilloche";
import { cn } from "@/lib/utils";

/**
 * Security-paper rosette generated from `seed`. Identical seeds always draw
 * identical seals, so a fingerprint doubles as a visual checksum.
 */
export function GuillocheSeal({
  seed,
  caption,
  className,
}: {
  seed: string;
  caption?: string;
  className?: string;
}) {
  const rings = guillocheRings(seed);

  return (
    <svg
      viewBox="0 0 200 200"
      fill="none"
      stroke="currentColor"
      className={cn("text-ornament", className)}
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="100" cy="100" r="98" strokeWidth="1.2" />
      <circle cx="100" cy="100" r="95" strokeWidth="0.4" />
      {rings.map((ring) => (
        <path
          key={ring.d.slice(0, 24)}
          d={ring.d}
          strokeWidth={ring.width}
          strokeOpacity={ring.opacity}
          strokeLinejoin="round"
        />
      ))}
      <circle cx="100" cy="100" r="64" strokeWidth="0.5" />
      {caption ? (
        <>
          <circle
            cx="100"
            cy="100"
            r="22"
            fill="var(--card)"
            strokeWidth="0.8"
          />
          <text
            x="100"
            y="103"
            textAnchor="middle"
            fill="currentColor"
            stroke="none"
            className="font-mono"
            fontSize="8"
            letterSpacing="0.5"
          >
            {caption}
          </text>
        </>
      ) : (
        <circle cx="100" cy="100" r="3" fill="currentColor" />
      )}
    </svg>
  );
}
