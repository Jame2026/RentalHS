"use client";
import { useTranslations } from "next-intl";
import type { ActivityRow } from "@/shared/types/dashboard.types";
import { formatDayMonthYear } from "@/shared/utils/date";
import { useAuth } from "@/frontend/hooks/useAuth";
import { DashboardTable } from "./DashboardTable";

const activityKeys = {
  payment: "activityPayment",
  invoice: "activityInvoice",
  contract: "activityContract",
  reading: "activityReading",
  maintenance: "activityMaintenance",
} as const;

export function RecentActivities({ rows }: { rows: ActivityRow[] }) {
  const t = useTranslations();
  const { canViewActivityLogs } = useAuth();
  return (
    <DashboardTable
      title={t("recentActivities")}
      href={canViewActivityLogs ? "/activity-logs" : undefined}
      rows={rows}
      rowLabel={(row) => t(activityKeys[row.kind]) + " · " + row.unit}
      searchText={(row) =>
        `${t(activityKeys[row.kind])} ${row.unit} ${row.user}`
      }
      columns={[
        {
          key: "activity",
          label: t("colActivity"),
          render: (row) => t(activityKeys[row.kind]),
        },
        { key: "unit", label: t("unit"), render: (row) => row.unit },
        { key: "user", label: t("colUser"), render: (row) => row.user },
        {
          key: "time",
          label: t("colTime"),
          render: (row) => formatDayMonthYear(row.time),
        },
      ]}
    />
  );
}
