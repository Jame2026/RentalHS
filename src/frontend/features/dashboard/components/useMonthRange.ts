"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { MonthPoint } from "@/shared/types/dashboard.types";
import type { Range } from "./ChartCard";

// Shared date-range state for the monthly charts. Defaults to 12 months.
export function useMonthRange(months: MonthPoint[]) {
  const t = useTranslations();
  const [range, setRange] = useState<Range>(12);
  return {
    range,
    setRange,
    data: months.slice(-range),
    options: [
      { value: 6 as const, label: t("last6Months") },
      { value: 12 as const, label: t("last12Months") },
    ],
    label: t("dateRange"),
  };
}
