import Image from "next/image";
import { MonogramMark } from "@/components/brand/monogram";
import { cn } from "@/lib/utils";

/** The client business's logo (or the monogram) beside its name — for customer-facing chrome. */
export function BusinessLockup({
  name,
  logoUrl,
  className,
}: {
  name: string;
  logoUrl: string | null;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2.5", className)}>
      {logoUrl ? (
        <Image
          src={logoUrl}
          alt=""
          width={36}
          height={36}
          className="size-9 shrink-0 rounded-sm object-contain"
        />
      ) : (
        <MonogramMark className="h-9 w-7 shrink-0" />
      )}
      <span className="truncate font-display text-lg font-extrabold tracking-tight">
        {name}
      </span>
    </span>
  );
}
