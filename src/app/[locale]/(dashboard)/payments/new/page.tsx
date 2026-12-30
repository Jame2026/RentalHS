import { forbidden } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Alert } from "@/frontend/components/ui/Alert";
import { PaymentDesk } from "@/frontend/features/payments/PaymentDesk";
import { ApiReadError, readApi } from "@/frontend/lib/server-api";
import type {
  PaymentListRow,
  PaymentTenantOption,
} from "@/shared/types/payment.types";

type DeskContextResponse = {
  initialTenantId: string | null;
  today: string;
  exchangeRate: string | null;
  exchangeRateDate: string | null;
  tenants: PaymentTenantOption[];
  latestPayments: PaymentListRow[];
};

export default async function RecordPaymentDeskPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const tenantId = Array.isArray(params.tenantId)
    ? params.tenantId[0]
    : params.tenantId;
  const invoiceId = Array.isArray(params.invoiceId)
    ? params.invoiceId[0]
    : params.invoiceId;

  let data: DeskContextResponse;
  try {
    data = await readApi<DeskContextResponse>("payments/desk-context", {
      tenantId,
      invoiceId,
    });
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

  return (
    <PaymentDesk
      locale={await getLocale()}
      today={data.today}
      exchangeRate={data.exchangeRate}
      initialTenants={data.tenants}
      initialTenantId={data.initialTenantId}
      initialLatestPayments={data.latestPayments}
    />
  );
}
