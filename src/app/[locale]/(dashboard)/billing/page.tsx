import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getBillingPage } from "@/backend/modules/billing";
import { billingPeriodSchema } from "@/shared/schemas/billing.schema";
import { billingMonth } from "@/shared/utils/date";
import { Alert } from "@/frontend/components/ui/Alert";
import { BillingPage } from "@/frontend/features/billing";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; propertyId?: string }>;
}) {
  const params = await searchParams;
  const current = billingMonth(new Date());
  const requested = params.period;
  const valid = !requested || billingPeriodSchema.safeParse(requested).success;
  const period = valid && requested ? requested : current;
  const propertyId = params.propertyId?.slice(0, 64) ?? "";
  const data = await getBillingPage({
    period,
    propertyId: propertyId || undefined,
  });
  if (data.state === "notFound") notFound();
  if (data.state === "denied") {
    const t = await getTranslations();
    return <Alert>{t("billingErrorDenied")}</Alert>;
  }
  return (
    <BillingPage
      initialPeriod={period}
      initialPropertyId={propertyId}
      currentYear={Number(current.slice(0, 4))}
      invalidPeriod={!valid}
      properties={data.properties}
      capabilities={data.capabilities}
      contracts={data.contracts}
      summary={data.summary}
      automation={data.automation}
    />
  );
}
