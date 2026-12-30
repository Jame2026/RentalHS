import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { isActivityLogsRequest } from "@/frontend/lib/activity-access";
import { Alert } from "@/frontend/components/ui/Alert";

export default async function Forbidden() {
  const t = await getTranslations();
  const activity = await isActivityLogsRequest();
  return (
    <main className="mx-auto grid min-h-screen max-w-md content-center gap-4 p-4">
      <h1 className="text-2xl font-semibold khmer-safe">{t("repDenied")}</h1>
      <Alert>
        <span className="khmer-safe">{t(activity ? "activityLogsDenied" : "repProblem_denied")}</span>
      </Alert>
      <Link className="btn btn-primary" href={`/${await getLocale()}/${activity ? "dashboard" : "reports"}`}>
        {t(activity ? "dashboard" : "repBack")}
      </Link>
    </main>
  );
}
