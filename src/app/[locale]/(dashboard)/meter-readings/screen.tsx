import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { readApi } from "@/frontend/lib/server-api";
import { Alert } from "@/frontend/components/ui/Alert";
import { MeterReadingsPage } from "@/frontend/features/meters/MeterReadingsPage";
import { billingPeriodSchema } from "@/shared/schemas/billing.schema";
import type { MeterReadingsPageData } from "@/shared/types/meter-reading.types";
import { billingMonth } from "@/shared/utils/date";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; propertyId?: string }>;
}) {
  const params = await searchParams;
  const current = billingMonth(new Date());
  const asked = billingPeriodSchema.safeParse(params.period);
  const period = asked.success ? asked.data : current;
  const propertyId = params.propertyId?.slice(0, 64);
  const data = await readApi<MeterReadingsPageData>("meter-readings-view", {
    period,
    propertyId,
  });
  if (data.state === "notFound") notFound();
  if (data.state === "denied") {
    const t = await getTranslations();
    return <Alert>{t("mtrDenied")}</Alert>;
  }
  return (
    <MeterReadingsPage
      // Another month starts with an empty form.
      key={`${period}:${propertyId ?? ""}`}
      initial={data}
      currentYear={Number(current.slice(0, 4))}
    />
  );
}
