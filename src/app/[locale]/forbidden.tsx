import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Alert } from "@/frontend/components/ui/Alert";

export default async function Forbidden() {
  const t = await getTranslations();
  return (
    <main className="mx-auto grid min-h-screen max-w-md content-center gap-4 p-4">
      <h1 className="text-2xl font-semibold khmer-safe">{t("repDenied")}</h1>
      <Alert>
        <span className="khmer-safe">{t("repProblem_denied")}</span>
      </Alert>
      <Link className="btn btn-primary" href={`/${await getLocale()}/reports`}>
        {t("repBack")}
      </Link>
    </main>
  );
}
