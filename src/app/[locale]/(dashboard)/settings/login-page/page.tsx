import { getTranslations } from "next-intl/server";
import type { LoginPageAdmin } from "@/shared/schemas/login-page.schema";
import { ApiReadError, readApi } from "@/frontend/lib/server-api";
import { Alert } from "@/frontend/components/ui/Alert";
import { LoginPageEditor } from "@/frontend/features/settings/login-page/LoginPageEditor";

export default async function LoginPageSettingsPage() {
  // Only API refusals render here; the sign-in redirect must pass through.
  const settings = await readApi<LoginPageAdmin>("login-page/settings").catch(
    (error: unknown) => {
      if (error instanceof ApiReadError) return error;
      throw error;
    },
  );
  if (settings instanceof ApiReadError) {
    const t = await getTranslations();
    return (
      <div className="grid gap-5">
        <h1 className="text-2xl font-semibold khmer-safe">{t("lpTitle")}</h1>
        <Alert>
          {t(settings.code === "FORBIDDEN" ? "lpForbidden" : "lpLoadError")}
        </Alert>
      </div>
    );
  }
  return <LoginPageEditor initial={settings} />;
}
