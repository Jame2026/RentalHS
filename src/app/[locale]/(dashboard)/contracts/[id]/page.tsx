import { getTranslations } from "next-intl/server";
import { Alert } from "@/frontend/components/ui/Alert";
import { ContractPage } from "@/frontend/features/contracts/ContractPage";
import { loadContract } from "../load";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const contract = await loadContract((await params).id);
  if (!contract) {
    const t = await getTranslations();
    return <Alert>{t("conDenied")}</Alert>;
  }
  // The key gives each contract its own form state.
  return <ContractPage key={contract.id} contract={contract} />;
}
