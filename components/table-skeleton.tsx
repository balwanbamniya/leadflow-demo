import { Skeleton } from "@/components/ui/skeleton";

export function TableSkeleton({
  columns = 5,
  rows = 8,
}: {
  columns?: number;
  rows?: number;
}) {
  return (
    <div className="space-y-4">
      <Skeleton className="h-12 w-72" />
      <div className="overflow-hidden rounded-lg bg-card ring-1 ring-border/70">
        <div className="flex gap-4 border-b border-foreground/40 p-3">
          {Array.from({ length: columns }).map((_, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static skeleton list, order never changes
            <Skeleton key={index} className="h-4 flex-1" />
          ))}
        </div>
        {Array.from({ length: rows }).map((_, rowIndex) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: static skeleton list, order never changes
            key={rowIndex}
            className="flex gap-4 border-b border-hairline p-3 last:border-0"
          >
            {Array.from({ length: columns }).map((_, colIndex) => (
              <Skeleton
                // biome-ignore lint/suspicious/noArrayIndexKey: static skeleton list, order never changes
                key={colIndex}
                className="h-4 flex-1"
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
