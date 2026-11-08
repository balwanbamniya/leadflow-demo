import { ShieldCheckIcon } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { EngravedStamp } from "@/components/ornament/engraved-stamp";
import { GuillocheSeal } from "@/components/ornament/guilloche-seal";
import { formatDate } from "@/lib/format";

const panelClass =
  "grid grid-cols-1 items-center gap-6 p-5 rounded-md border border-border bg-accent/40 sm:grid-cols-[auto_1fr_auto] sm:p-6";

/** Splits a hex digest into 4-char groups so it wraps and reads cleanly. */
function groupHash(hash: string) {
  return hash.match(/.{1,4}/g)?.join(" ") ?? hash;
}

/**
 * Security panel: a guilloché seal drawn from the document fingerprint, the
 * SHA-256 itself, and an engraved authentication stamp.
 */
export function VerificationPanel({
  fingerprint,
  documentNumber,
  issuedAt,
  stamp,
}: {
  fingerprint: string;
  documentNumber: string;
  issuedAt: Date;
  stamp: string;
}) {
  return (
    <section aria-labelledby="verification-heading" className={panelClass}>
      <GuillocheSeal
        seed={fingerprint}
        caption={fingerprint.slice(0, 6).toUpperCase()}
        className="mx-auto size-28 sm:size-32"
      />

      <div className="min-w-0 space-y-3">
        <h3
          id="verification-heading"
          className="flex items-center gap-2 eyebrow text-foreground"
        >
          <ShieldCheckIcon
            className="size-3.5 text-success"
            aria-hidden="true"
          />
          Document fingerprint · SHA-256
        </h3>
        <p className="font-mono text-xs leading-relaxed break-all text-foreground">
          {groupHash(fingerprint)}
        </p>
        <p className="text-xs text-muted-foreground">
          Computed from the number, customer, line items and totals. Any change
          to them changes this fingerprint and the seal beside it.
        </p>
        <CopyButton value={fingerprint} label="Fingerprint" />
      </div>

      <EngravedStamp
        status={stamp}
        detail={`${documentNumber} · ${formatDate(issuedAt)}`}
        className="mx-auto size-32 sm:size-36"
      />
    </section>
  );
}
