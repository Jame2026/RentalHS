import { getTranslations } from "next-intl/server";
import { Alert } from "@/frontend/components/ui/Alert";
import { ApiReadError, readApi } from "@/frontend/lib/server-api";
import {
  InventorySettings,
  type InventoryOptions,
} from "@/frontend/features/inventory/InventorySettings";

export default async function InventorySettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ property?: string; tab?: string; form?: string }>;
}) {
  const [{ tab, form, property }, options] = await Promise.all([
    searchParams,
    readApi<InventoryOptions>("inventory-options").catch((error: unknown) => {
      if (error instanceof ApiReadError && error.code === "FORBIDDEN")
        return null;
      throw error;
    }),
  ]);
  if (!options) {
    const t = await getTranslations();
    return <Alert>{t("invDenied")}</Alert>;
  }
  const kind = tab === "assets" ? "asset" : "stock";
  return (
    <InventorySettings
      key={kind + ":" + (form ?? "")}
      showChoices={tab === "choices"}
      initialProperty={property}
      kind={kind}
      formId={form}
      options={options}
    />
  );
}
