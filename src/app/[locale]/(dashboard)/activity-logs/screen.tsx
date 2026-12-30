import { Suspense } from "react";
import { forbidden } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Alert } from "@/frontend/components/ui/Alert";
import ActivityLogsPage from "@/frontend/features/activity-logs/ActivityLogsPage";
import { ApiReadError, readApi } from "@/frontend/lib/server-api";
import type { ActivityPage } from "@/shared/activity-logs";

export default async function ActivityLogs({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, t] = await Promise.all([searchParams, getTranslations()]);
  const query = Object.fromEntries(
    Object.entries(params).map(([key, value]) => [
      key,
      Array.isArray(value) ? value[0] : value,
    ]),
  );

  return (
    <Suspense
      key={JSON.stringify(query)}
      fallback={
        <p role="status" className="khmer-safe">
          {t("activityLogsLoading")}
        </p>
      }
    >
      <ActivityResults query={query} />
    </Suspense>
  );
}

async function ActivityResults({
  query,
}: {
  query: Record<string, string | undefined>;
}) {
  let data: ActivityPage;
  try {
    data = await readApi<ActivityPage>("activity-logs", query);
  } catch (error) {
    if (error instanceof ApiReadError && error.code === "FORBIDDEN")
      forbidden();
    if (!(error instanceof ApiReadError || error instanceof TypeError))
      throw error;
    const t = await getTranslations();
    return <Alert>{t("activityLogsLoadError")}</Alert>;
  }
  return <ActivityLogsPage data={data} locale={await getLocale()} />;
}
