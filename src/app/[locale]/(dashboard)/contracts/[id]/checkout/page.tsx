import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Alert } from "@/frontend/components/ui/Alert";
import { CheckoutPage } from "@/frontend/features/contracts/CheckoutPage";
import { loadContract } from "../../load";

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const contract = await loadContract(id);
  if (contract) {
    // An ended contract has nothing left to check out.
    if (!contract.can.checkout)
      redirect(`/${locale}/contracts/${encodeURIComponent(id)}`);
    return <CheckoutPage key={contract.id} contract={contract} />;
  }
  const t = await getTranslations();
  return <Alert>{t("conDenied")}</Alert>;
}
