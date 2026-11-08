import Link from "next/link";
import type { ReactNode } from "react";

/** A ruled list row: linked title, a muted meta line, and a trailing chip. */
export function RecordRow({
  href,
  title,
  meta,
  trailing,
}: {
  href?: string;
  title: ReactNode;
  meta?: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <li className="flex items-center justify-between gap-4 border-b border-hairline py-3 last:border-0">
      <div className="min-w-0">
        {href ? (
          <Link
            href={href}
            className="font-medium text-foreground hover:text-link"
          >
            {title}
          </Link>
        ) : (
          <p className="font-medium text-foreground">{title}</p>
        )}
        {meta && (
          <p className="mt-0.5 text-sm tabular text-muted-foreground">{meta}</p>
        )}
      </div>
      {trailing && <div className="shrink-0">{trailing}</div>}
    </li>
  );
}

export function RecordList({
  children,
  emptyText,
  isEmpty,
}: {
  children: ReactNode;
  emptyText: string;
  isEmpty: boolean;
}) {
  if (isEmpty)
    return <p className="py-3 text-sm text-muted-foreground">{emptyText}</p>;
  return <ul>{children}</ul>;
}
