import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-sm space-y-4">
      <Skeleton className="h-6 w-40" />
      <Skeleton className="h-80" />
    </div>
  );
}
