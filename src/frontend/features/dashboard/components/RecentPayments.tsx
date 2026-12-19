"use client";
import { useTranslations } from "next-intl";
import type { PaymentRow } from "@/shared/types/dashboard.types";
import { formatDayMonthYear } from "@/shared/utils/date";
import { formatMoney } from "@/frontend/utils/format-currency";
import { DashboardTable } from "./DashboardTable";
import { StatusBadge, useStatusOptions } from "./StatusBadge";
import { methodKeys } from "./status";

export function RecentPayments({ rows }: { rows: PaymentRow[] }) {
  const t = useTranslations();
  const options = useStatusOptions(["paid", "partial"]);
  return (
    <DashboardTable
      title={t("recentPayments")}
      href="/payments"
      rows={rows}
      rowLabel={(row) => row.tenant}
      searchText={(row) => `${row.tenant} ${row.unit}`}
      status={{ of: (row) => row.status, options }}
      columns={[
        { key: "tenant", label: t("tenant"), render: (row) => row.tenant },
        { key: "unit", label: t("unit"), render: (row) => row.unit },
        {
          key: "amount",
          label: t("colAmount"),
          align: "end",
          render: (row) => formatMoney(row.amount, row.currency),
        },
        {
          key: "date",
          label: t("colDate"),
          render: (row) => formatDayMonthYear(row.date),
        },
        {
          key: "method",
          label: t("colMethod"),
          render: (row) => t(methodKeys[row.method]),
        },
        {
          key: "status",
          label: t("status"),
          render: (row) => <StatusBadge status={row.status} />,
        },
      ]}
    />
  );
}
