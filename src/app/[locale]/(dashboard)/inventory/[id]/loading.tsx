import { Skeleton } from "@/frontend/components/ui/Skeleton";

export default function Loading() {
  return (
    <div className="grid gap-5">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-12 w-72" />
      <div className="grid gap-4 sm:grid-cols-3">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
      <Skeleton className="h-80" />
    </div>
  );
}
