import { getTranslations } from "next-intl/server";
import type { ExchangeRateView } from "@/shared/schemas/exchange-rate.schema";
import { ApiReadError, readApi } from "@/frontend/lib/server-api";
import { Alert } from "@/frontend/components/ui/Alert";
import { ExchangeRateEditor } from "@/frontend/features/settings/exchange-rate/ExchangeRateEditor";

export default async function ExchangeRatePage() {
  // Only API refusals render here; the sign-in redirect must pass through.
  const settings = await readApi<ExchangeRateView>("exchange-rate").catch(
    (error: unknown) => {
      if (error instanceof ApiReadError) return error;
      throw error;
    },
  );
  if (settings instanceof ApiReadError) {
    const t = await getTranslations();
    return (
      <div className="grid gap-5">
        <h1 className="text-2xl font-semibold khmer-safe">{t("fxTitle")}</h1>
        <Alert>
          {t(settings.code === "FORBIDDEN" ? "numForbidden" : "numLoadError")}
        </Alert>
      </div>
    );
  }
  return <ExchangeRateEditor initial={settings} />;
}
