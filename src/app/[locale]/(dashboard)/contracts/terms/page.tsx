import { getTranslations } from "next-intl/server";
import { ApiReadError, readApi } from "@/frontend/lib/server-api";
import { Alert } from "@/frontend/components/ui/Alert";
import { AgreementTermsPage } from "@/frontend/features/contracts/AgreementTermsPage";
import type { AgreementTemplatesResponse } from "@/frontend/features/contracts/api/agreements.api";

export default async function Page() {
  const data = await load();
  if (!data) {
    const t = await getTranslations();
    return <Alert>{t("conDenied")}</Alert>;
  }
  return (
    <AgreementTermsPage
      initialDraft={data.draft}
      initialPublished={data.versions[0] ?? null}
      canEdit={data.canEdit}
    />
  );
}

async function load() {
  try {
    return await readApi<AgreementTemplatesResponse>("agreement-template");
  } catch (error) {
    if (error instanceof ApiReadError && error.code === "FORBIDDEN")
      return null;
    throw error;
  }
}
