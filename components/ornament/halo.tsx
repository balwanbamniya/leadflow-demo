import { cn } from "@/lib/utils";

const RAYS = 36;

const rays = Array.from({ length: RAYS }, (_, i) => {
  const angle = (i / RAYS) * Math.PI * 2;
  const inner = i % 2 === 0 ? 62 : 70;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return `M${(100 + inner * cos).toFixed(1)} ${(100 + inner * sin).toFixed(1)}L${(100 + 96 * cos).toFixed(1)} ${(100 + 96 * sin).toFixed(1)}`;
}).join("");

/** Mucha-style radiant disc placed behind portraits and the monogram. */
export function Halo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 200 200"
      fill="none"
      stroke="currentColor"
      className={cn("text-ornament", className)}
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="100" cy="100" r="98" strokeWidth="0.8" />
      <circle cx="100" cy="100" r="58" strokeWidth="0.8" />
      <circle cx="100" cy="100" r="54" strokeWidth="0.4" />
      <path d={rays} strokeWidth="0.6" strokeLinecap="round" />
    </svg>
  );
}
