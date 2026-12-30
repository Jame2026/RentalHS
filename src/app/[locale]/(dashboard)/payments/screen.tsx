import { Suspense } from "react";
import { forbidden } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Alert } from "@/frontend/components/ui/Alert";
import PaymentsPage from "@/frontend/features/payments/PaymentsPage";
import { ApiReadError, readApi } from "@/frontend/lib/server-api";
import type { PaymentPageData } from "@/shared/types/payment.types";

export default async function Payments({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, t] = await Promise.all([searchParams, getTranslations()]);
  const query = Object.fromEntries(
    Object.entries(params).map(([key, value]) => [
      key,
      Array.isArray(value) ? value[0] : value,
    ]),
  );

  return (
    <Suspense
      key={JSON.stringify(query)}
      fallback={
        <p role="status" className="khmer-safe">
          {t("paymentsLoading")}
        </p>
      }
    >
      <PaymentsResults query={query} />
    </Suspense>
  );
}

async function PaymentsResults({
  query,
}: {
  query: Record<string, string | undefined>;
}) {
  let data: PaymentPageData;
  try {
    data = await readApi<PaymentPageData>("payments", query);
  } catch (error) {
    if (error instanceof ApiReadError && error.code === "FORBIDDEN") {
      forbidden();
    }
    if (!(error instanceof ApiReadError || error instanceof TypeError)) {
      throw error;
    }
    const t = await getTranslations();
    return <Alert tone="error">{t("paymentsLoadError")}</Alert>;
  }
  return <PaymentsPage data={data} locale={await getLocale()} />;
}
