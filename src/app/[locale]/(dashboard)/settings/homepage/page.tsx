import { getTranslations } from "next-intl/server";
import type { HomepageAdmin } from "@/shared/schemas/homepage.schema";
import { ApiReadError, readApi } from "@/frontend/lib/server-api";
import { Alert } from "@/frontend/components/ui/Alert";
import { HomepageEditor } from "@/frontend/features/settings/homepage/HomepageEditor";

export default async function HomepageSettingsPage() {
  const settings = await readApi<HomepageAdmin>("homepage/settings").catch(
    (error: unknown) => {
      if (error instanceof ApiReadError) return error;
      throw error;
    },
  );
  if (settings instanceof ApiReadError) {
    const t = await getTranslations();
    return (
      <div className="grid gap-5">
        <h1 className="text-2xl font-semibold khmer-safe">{t("hpTitle")}</h1>
        <Alert>
          {t(settings.code === "FORBIDDEN" ? "hpForbidden" : "hpLoadError")}
        </Alert>
      </div>
    );
  }
  return <HomepageEditor initial={settings} />;
}
