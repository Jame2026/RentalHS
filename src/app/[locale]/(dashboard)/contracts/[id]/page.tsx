import { getTranslations } from "next-intl/server";
import { Alert } from "@/frontend/components/ui/Alert";
import { ContractPage } from "@/frontend/features/contracts/ContractPage";
import { loadContract } from "../load";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const contract = await loadContract(id);
  if (!contract) {
    const t = await getTranslations();
    return <Alert>{t("conDenied")}</Alert>;
  }
  const initialTab = query.tab === "agreement" ? "agreement" : "overview";
  // The key gives each contract its own form state.
  return (
    <ContractPage
      key={contract.id}
      contract={contract}
      initialTab={initialTab}
    />
  );
}
