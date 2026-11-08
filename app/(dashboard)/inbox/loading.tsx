import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <Skeleton className="h-[32rem]" />
      <Skeleton className="hidden h-[32rem] lg:block" />
    </div>
  );
}
