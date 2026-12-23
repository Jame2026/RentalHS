import { getTranslations } from "next-intl/server";
import type { DocumentNumberSettings } from "@/shared/schemas/document-number.schema";
import { ApiReadError, readApi } from "@/frontend/lib/server-api";
import { Alert } from "@/frontend/components/ui/Alert";
import { NumberingEditor } from "@/frontend/features/settings/numbering/NumberingEditor";

export default async function NumberingSettingsPage() {
  // Only API refusals render here; the sign-in redirect must pass through.
  const settings = await readApi<DocumentNumberSettings>(
    "document-numbers",
  ).catch((error: unknown) => {
    if (error instanceof ApiReadError) return error;
    throw error;
  });
  if (settings instanceof ApiReadError) {
    const t = await getTranslations();
    return (
      <div className="grid gap-5">
        <h1 className="text-2xl font-semibold khmer-safe">{t("numTitle")}</h1>
        <Alert>
          {t(settings.code === "FORBIDDEN" ? "numForbidden" : "numLoadError")}
        </Alert>
      </div>
    );
  }
  return <NumberingEditor initial={settings} />;
}
