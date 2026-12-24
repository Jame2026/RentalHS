import { Suspense } from "react";
import { Skeleton } from "@/frontend/components/ui/Skeleton";
import { ReportPage } from "@/frontend/features/reports/ReportPage";
import type { ReportView } from "@/shared/types/report.types";
import { load } from "../load";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ key: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { key } = await params;
  const query = Object.fromEntries(
    Object.entries(await searchParams).flatMap(([name, value]) =>
      typeof value === "string" && value ? [[name, value]] : [],
    ),
  );
  // A new key shows the placeholder again whenever the filters change.
  return (
    <Suspense key={JSON.stringify(query)} fallback={<Loading />}>
      <Report name={key} query={query} />
    </Suspense>
  );
}

async function Report({
  name,
  query,
}: {
  name: string;
  query: Record<string, string>;
}) {
  const result = await load<ReportView>(
    "reports/" + encodeURIComponent(name),
    query,
  );
  if ("problem" in result) return result.problem;
  return <ReportPage view={result.data} />;
}

function Loading() {
  return (
    <div className="grid gap-5" aria-busy="true">
      <Skeleton className="h-14 w-72" />
      <Skeleton className="h-24" />
      <Skeleton className="h-24" />
      <Skeleton className="h-96" />
    </div>
  );
}
