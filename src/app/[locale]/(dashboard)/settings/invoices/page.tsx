import { getTranslations } from "next-intl/server";
import { ApiReadError, readApi } from "@/frontend/lib/server-api";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Alert } from "@/frontend/components/ui/Alert";
import { InvoiceSettingsEditor } from "@/frontend/features/settings/invoices/InvoiceSettingsEditor";

export default async function InvoiceSettingsPage() {
  const t = await getTranslations();
  const result = await readApi<{
    properties: { id: string; name: string }[];
    sample: boolean;
  }>("invoice-settings").catch((error: unknown) => {
    if (error instanceof ApiReadError) return error;
    throw error;
  });
  return (
    <div className="grid min-w-0 gap-5">
      <PageHeader title={t("invoiceSettingsTitle")} />
      {result instanceof ApiReadError ? (
        <Alert>{t("invTplLoadError")}</Alert>
      ) : (
        <InvoiceSettingsEditor {...result} />
      )}
    </div>
  );
}
