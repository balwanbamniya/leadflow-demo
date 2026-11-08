import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-48" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-48" />
        <div className="space-y-4 lg:col-span-2">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-64" />
        </div>
      </div>
    </div>
  );
}
