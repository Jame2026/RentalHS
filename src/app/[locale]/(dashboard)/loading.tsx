import { Skeleton } from "@/frontend/components/ui/Skeleton";

export default function Loading() {
  return (
    <div className="grid gap-5" aria-busy="true">
      <Skeleton className="h-7 w-48 max-w-full" />
      <Skeleton className="h-10" />
      <Skeleton className="h-72" />
    </div>
  );
}
