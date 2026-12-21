import { Skeleton } from "@/frontend/components/ui/Skeleton";

export default function Loading() {
  return (
    <div className="grid gap-5" aria-busy="true">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-10 w-64" />
      </div>
      <div className="grid gap-5 xl:grid-cols-[2fr_1fr]">
        <div className="grid gap-5">
          <Skeleton className="h-96" />
          <Skeleton className="h-52" />
        </div>
        <div className="grid content-start gap-5">
          <Skeleton className="h-52" />
          <Skeleton className="h-96" />
        </div>
      </div>
    </div>
  );
}
