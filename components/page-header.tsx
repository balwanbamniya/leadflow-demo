import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Whiplash } from "@/components/ornament/whiplash";
import { cn } from "@/lib/utils";

const backLinkClass =
  "inline-flex items-center gap-1.5 eyebrow text-muted-foreground hover:text-foreground focus-visible:text-foreground";

const titleClass =
  "mt-2 font-display type-display font-extrabold text-balance text-foreground";

/**
 * Page masthead: Nouveau italic eyebrow, a Swiss display title, and a
 * hairline that ends in a whiplash terminal.
 */
export function PageHeader({
  title,
  eyebrow,
  description,
  actions,
  back,
  meta,
  className,
}: {
  title: ReactNode;
  eyebrow?: string;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
  /** Small inline details next to the title, e.g. a status chip. */
  meta?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("space-y-5", className)}>
      {back && (
        <Link href={back.href} className={cn(backLinkClass, "print:hidden")}>
          <ArrowLeftIcon className="size-3.5" aria-hidden="true" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {eyebrow && (
            <p className="font-nouveau text-sm italic text-info">{eyebrow}</p>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <h1 className={titleClass}>{title}</h1>
            {meta && <div className="mt-2 flex items-center gap-2">{meta}</div>}
          </div>
          {description && (
            <p className="mt-3 max-w-2xl text-sm text-pretty text-muted-foreground">
              {description}
            </p>
          )}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2 sm:justify-end print:hidden">
            {actions}
          </div>
        )}
      </div>
      <div className="flex items-center gap-3 print:hidden" aria-hidden="true">
        <span className="h-px flex-1 bg-border" />
        <Whiplash className="h-3 w-20 shrink-0" />
      </div>
    </header>
  );
}
