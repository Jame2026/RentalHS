"use client";
import { useTranslations } from "next-intl";
import type { InvoiceRow } from "@/shared/types/dashboard.types";
import { formatDayMonthYear } from "@/shared/utils/date";
import { formatMoney } from "@/frontend/utils/format-currency";
import { DashboardTable } from "./DashboardTable";
import { StatusBadge, useStatusOptions } from "./StatusBadge";

export function OverdueInvoices({ rows }: { rows: InvoiceRow[] }) {
  const t = useTranslations();
  const options = useStatusOptions(["overdue", "partial", "unpaid"]);
  return (
    <DashboardTable
      title={t("outstandingInvoices")}
      href="/invoices"
      rows={rows}
      rowLabel={(row) => row.number}
      searchText={(row) => `${row.number} ${row.tenant} ${row.unit}`}
      status={{ of: (row) => row.status, options }}
      columns={[
        { key: "number", label: t("invoice"), render: (row) => row.number },
        { key: "tenant", label: t("tenant"), render: (row) => row.tenant },
        { key: "unit", label: t("unit"), render: (row) => row.unit },
        {
          key: "amount",
          label: t("colAmount"),
          align: "end",
          render: (row) => formatMoney(row.amount, row.currency),
        },
        {
          key: "due",
          label: t("colDueDate"),
          render: (row) => formatDayMonthYear(row.dueDate),
        },
        {
          key: "days",
          label: t("colDaysOverdue"),
          align: "end",
          render: (row) => row.daysOverdue,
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
