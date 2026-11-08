import Image from "next/image";
import { Monogram, MonogramMark } from "@/components/brand/monogram";
import { type Issuer, taxIdCaption } from "@/lib/issuer";
import { cn } from "@/lib/utils";

const detailClass = "text-xs leading-relaxed text-muted-foreground";

/**
 * The sender block of a quote or invoice: logo (or the monogram) and the
 * business identity from settings. Without an issuer — the design-system
 * showcase — it falls back to the LeadFlow lockup.
 */
export function Letterhead({ issuer }: { issuer?: Issuer }) {
  if (!issuer) return <Monogram className="text-foreground" />;

  const contact = [issuer.email, issuer.phone, issuer.website].filter(Boolean);

  return (
    <div className="flex items-start gap-3">
      {issuer.logoUrl ? (
        <Image
          src={issuer.logoUrl}
          alt=""
          width={56}
          height={56}
          className="size-14 shrink-0 rounded-sm object-contain"
        />
      ) : (
        <MonogramMark className="h-12 w-10 text-foreground" />
      )}
      <div className="min-w-0 space-y-1">
        <p className="font-display text-lg font-extrabold tracking-tight text-foreground">
          {issuer.name}
        </p>
        {issuer.legalName && issuer.legalName !== issuer.name && (
          <p className={detailClass}>{issuer.legalName}</p>
        )}
        {issuer.address && (
          <p className={cn(detailClass, "whitespace-pre-line")}>
            {issuer.address}
          </p>
        )}
        {contact.length > 0 && (
          <p className={detailClass}>{contact.join(" · ")}</p>
        )}
        {issuer.taxId && (
          <p className={cn(detailClass, "tabular")}>
            {taxIdCaption(issuer.taxLabel)} {issuer.taxId}
          </p>
        )}
      </div>
    </div>
  );
}
