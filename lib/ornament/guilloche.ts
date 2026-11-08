/**
 * Deterministic guilloché geometry. Every seal is drawn from a seed string
 * (usually a document fingerprint), so the same document always renders the
 * same rosette and two different documents never look alike.
 */

export type GuillocheRing = { d: string; width: number; opacity: number };

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/** Bytes from a hex string, or a cheap string hash when the seed isn't hex. */
function seedBytes(seed: string): number[] {
  const hex = seed.replace(/[^0-9a-f]/gi, "");
  if (hex.length >= 16) {
    const bytes: number[] = [];
    for (let i = 0; i + 1 < hex.length; i += 2) {
      bytes.push(Number.parseInt(hex.slice(i, i + 2), 16));
    }
    return bytes;
  }
  let h = 2166136261;
  const bytes: number[] = [];
  for (let i = 0; i < 32; i++) {
    h ^= seed.charCodeAt(i % Math.max(seed.length, 1)) + i;
    h = Math.imul(h, 16777619) >>> 0;
    bytes.push(h & 0xff);
  }
  return bytes;
}

function pick(byte: number, min: number, max: number) {
  return min + (byte % (max - min + 1));
}

/** Next integer >= start that is coprime with n. */
function coprime(n: number, start: number) {
  let value = start;
  while (gcd(n, value) !== 1) value++;
  return value;
}

/**
 * Hypotrochoid scaled so its outer radius equals `radius`, centred on (cx, cy).
 * With R and r coprime the curve has R petals and closes after r turns.
 */
function hypotrochoid(
  R: number,
  r: number,
  dRatio: number,
  radius: number,
  rotation: number,
  cx: number,
  cy: number,
) {
  const d = r * dRatio;
  const scale = radius / (R - r + d);
  const steps = R * 18;
  const total = Math.PI * 2 * r;
  const k = (R - r) / r;
  const parts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * total;
    const x = (R - r) * Math.cos(t) + d * Math.cos(k * t);
    const y = (R - r) * Math.sin(t) - d * Math.sin(k * t);
    const xr = x * Math.cos(rotation) - y * Math.sin(rotation);
    const yr = x * Math.sin(rotation) + y * Math.cos(rotation);
    parts.push(
      `${i === 0 ? "M" : "L"}${(cx + xr * scale).toFixed(1)} ${(cy + yr * scale).toFixed(1)}`,
    );
  }
  return `${parts.join("")}Z`;
}

/** Rose band: radius oscillates between inner and outer, `petals` times. */
function roseBand(
  petals: number,
  inner: number,
  outer: number,
  phase: number,
  cx: number,
  cy: number,
  samplesPerPetal = 10,
) {
  const steps = petals * samplesPerPetal;
  const mid = (inner + outer) / 2;
  const amp = (outer - inner) / 2;
  const parts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const rad = mid + amp * Math.cos(petals * t + phase);
    parts.push(
      `${i === 0 ? "M" : "L"}${(cx + rad * Math.cos(t)).toFixed(1)} ${(cy + rad * Math.sin(t)).toFixed(1)}`,
    );
  }
  return `${parts.join("")}Z`;
}

/** `copies` phase-shifted rose bands woven into one lattice path. */
function lattice(
  petals: number,
  copies: number,
  inner: number,
  outer: number,
  phase: number,
  cx: number,
  cy: number,
) {
  const step = (Math.PI * 2) / copies;
  return Array.from({ length: copies }, (_, i) =>
    roseBand(petals, inner, outer, phase + i * step, cx, cy),
  ).join("");
}

/** Rings for a seal drawn in a `size`×`size` viewBox. */
export function guillocheRings(seed: string, size = 200): GuillocheRing[] {
  const b = seedBytes(seed);
  const c = size / 2;

  const outerPetals = pick(b[0], 22, 34);
  const outerCopies = pick(b[1], 6, 9);
  const midPetals = pick(b[2], 12, 18);
  const midCopies = pick(b[3], 5, 7);
  const roseR = pick(b[4], 9, 15);
  const roser = coprime(roseR, pick(b[5], 4, 7));
  const phase = (b[6] / 255) * Math.PI * 2;

  return [
    {
      d: lattice(outerPetals, outerCopies, c * 0.7, c * 0.9, phase, c, c),
      width: 0.35,
      opacity: 0.9,
    },
    {
      d: roseBand(outerPetals * 2, c * 0.66, c * 0.7, phase, c, c),
      width: 0.6,
      opacity: 0.8,
    },
    {
      d: lattice(midPetals, midCopies, c * 0.42, c * 0.62, -phase, c, c),
      width: 0.35,
      opacity: 0.85,
    },
    {
      d: hypotrochoid(roseR, roser, 0.6, c * 0.34, phase, c, c),
      width: 0.4,
      opacity: 0.75,
    },
  ];
}
