import { cn } from "@/lib/utils";

type BotanicalProps = { className?: string };

const svgProps = {
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  focusable: false,
} as const;

/** Line-art iris with sword leaves and a whiplash tendril — hero and auth art. */
export function IrisBloom({ className }: BotanicalProps) {
  return (
    <svg
      viewBox="0 0 240 400"
      className={cn("text-ornament", className)}
      aria-hidden="true"
      {...svgProps}
    >
      <circle cx="120" cy="140" r="72" strokeWidth="0.6" strokeOpacity="0.5" />
      <circle cx="120" cy="140" r="66" strokeWidth="0.4" strokeOpacity="0.35" />

      <g strokeWidth="1.2">
        <path d="M120 400c-2-60 4-120 0-190" />
        <path
          d="M118 398C90 352 68 300 66 236c-1-28 4-46 14-60 0 60 14 124 42 184Z"
          fill="currentColor"
          fillOpacity="0.08"
        />
        <path
          d="M124 392c22-42 34-92 30-142-2-20-8-30-14-36 6 48 0 106-20 158Z"
          fill="currentColor"
          fillOpacity="0.12"
        />
        <path d="M122 398c28-38 48-78 54-130 4-32-4-54-18-64-8-6-16 0-12 8 4 6 12 2 10-4" />
        <path d="M120 280c14-18 30-34 48-44" />
        <path
          d="M168 236c4-14 14-22 24-24-2 12-10 22-24 24Z"
          fill="currentColor"
          fillOpacity="0.2"
        />
        <path d="M120 240c-20-4-34-18-32-32 2-10 12-12 16-4 3 6-4 10-7 6" />
      </g>

      <g strokeWidth="1.3">
        <path
          d="M120 168c-14-28-14-64 0-90 14 26 14 62 0 90Z"
          fill="var(--card)"
        />
        <path
          d="M116 166c-20-14-32-38-28-66 14 12 26 36 28 66Z"
          fill="var(--card)"
        />
        <path
          d="M124 166c20-14 32-38 28-66-14 12-26 36-28 66Z"
          fill="var(--card)"
        />
        <path
          d="M118 170c-18-2-44 6-56 26-6 12 0 24 12 20 14-6 28-26 44-40Z"
          fill="currentColor"
          fillOpacity="0.14"
        />
        <path
          d="M122 170c18-2 44 6 56 26 6 12 0 24-12 20-14-6-28-26-44-40Z"
          fill="currentColor"
          fillOpacity="0.14"
        />
        <path
          d="M120 172c-8 14-10 32 0 48 10-16 8-34 0-48Z"
          fill="var(--card)"
        />
      </g>

      <g strokeWidth="0.6">
        <path d="M120 160V92M112 150c-6-10-10-22-12-36M128 150c6-10 10-22 12-36" />
        <path d="M112 176c-14 8-30 20-40 32M128 176c14 8 30 20 40 32M120 182v30" />
      </g>
    </svg>
  );
}

/** Small lily on a curved stem — the empty-state illustration. */
export function LilyStem({ className }: BotanicalProps) {
  return (
    <svg
      viewBox="0 0 120 160"
      className={cn("text-ornament", className)}
      aria-hidden="true"
      {...svgProps}
    >
      <g strokeWidth="1.1">
        <path d="M60 158c-2-32 4-60 0-88" />
        <path
          d="M60 140c-20-10-30-28-28-48 12 10 22 26 28 44Z"
          fill="currentColor"
          fillOpacity="0.12"
        />
        <path
          d="M61 120c17-8 27-24 25-42-12 10-22 24-25 40Z"
          fill="currentColor"
          fillOpacity="0.12"
        />
        <path d="M60 72c-8-14-8-32 0-46 8 14 8 32 0 46Z" fill="var(--card)" />
        <path d="M58 70C42 64 30 50 30 36c0-8 8-10 10-4 1 4-3 6-5 3M58 70C48 60 44 48 46 38" />
        <path d="M62 70c16-6 28-20 28-34 0-8-8-10-10-4-1 4 3 6 5 3M62 70c10-10 14-22 12-32" />
      </g>
      <g strokeWidth="0.7">
        <path d="M60 60V22M56 58l-5-34M64 58l5-34" />
      </g>
      <g fill="currentColor" stroke="none">
        <circle cx="60" cy="20" r="1.6" />
        <circle cx="50.6" cy="22.6" r="1.4" />
        <circle cx="69.4" cy="22.6" r="1.4" />
      </g>
      <path d="M22 158h76" strokeWidth="0.6" />
    </svg>
  );
}
