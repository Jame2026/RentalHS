"use client";
import { useLocale, useTranslations } from "next-intl";
import type { Rental } from "@/shared/schemas/room.schema";
import type { DashboardOverview as Overview } from "@/shared/types/dashboard.types";
import { summarizeRooms } from "@/shared/utils/room";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Badge } from "@/frontend/components/ui/Badge";
import { formatMoney } from "@/frontend/utils/format-currency";
import {
  BanknotesIcon,
  BuildingOutlineIcon,
  BuildingStorefrontIcon,
  CalendarDaysIcon,
  CheckCircleIcon,
  DocumentCurrencyDollarIcon,
  ExclamationTriangleIcon,
  KeyIcon,
  PresentationChartLineIcon,
  UserPlusIcon,
  UsersIcon,
  WrenchScrewdriverIcon,
} from "@/frontend/lib/icons";
import { useTenants } from "../tenants";
import { DashboardActions } from "./components/DashboardActions";
import { ExpiringContracts } from "./components/ExpiringContracts";
import { FinancialSummaryCard } from "./components/FinancialSummaryCard";
import { MaintenanceRequests } from "./components/MaintenanceRequests";
import { MonthlyCollectionsChart } from "./components/MonthlyCollectionsChart";
import { OccupancyTrendChart } from "./components/OccupancyTrendChart";
import { OutstandingBalanceChart } from "./components/OutstandingBalanceChart";
import { OverdueInvoices } from "./components/OverdueInvoices";
import { RecentActivities } from "./components/RecentActivities";
import { RecentPayments } from "./components/RecentPayments";
import { RoomStatusChart } from "./components/RoomStatusChart";
import { StatisticsCard } from "./components/StatisticsCard";

// Room figures update live from the shared rentals cache, so assigning a
// tenant in a modal changes the counts without a reload.
export function DashboardOverview({
  initial,
  overview,
  dateLabel,
}: {
  initial: Rental[];
  overview: Overview;
  dateLabel: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const rows = useTenants(initial);
  const { finance, capabilities } = overview;
  const { financial } = finance;
  const { occupied, available, maintenance, reserved } = summarizeRooms(rows);
  const rooms = rows.length;
  const rate = rooms ? ((100 * occupied) / rooms).toFixed(1) : "0";
  const link = (path: string) => `/${locale}${path}`;
  const money = (amount: number) => formatMoney(amount, financial.currency);
  return (
    <div className="grid gap-6">
      <PageHeader
        title={t("dashboard")}
        subtitle={t("overviewFor", { date: dateLabel })}
        actions={
          <DashboardActions
            rows={rows}
            canAssign={capabilities.canAssign}
            canBill={capabilities.canBill}
          />
        }
      />
      {overview.sample && (
        <p className="flex flex-wrap items-center gap-2 text-xs text-secondary-text">
          <Badge tone="warning">{t("sampleData")}</Badge>
          {t("sampleNote")}
        </p>
      )}
      <p className="text-sm text-secondary-text">
        {t("dashboardCurrencyNote", { currency: financial.currency })}
      </p>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <FinancialSummaryCard
          icon={PresentationChartLineIcon}
          tone="primary"
          title={t("expectedIncome")}
          value={money(financial.expected)}
          description={t("billedThisMonth")}
        />
        <FinancialSummaryCard
          icon={BanknotesIcon}
          tone="success"
          title={t("collectedThisMonth")}
          value={money(financial.collected)}
          description={t("currentBillingMonth")}
        />
        <FinancialSummaryCard
          icon={DocumentCurrencyDollarIcon}
          tone="warning"
          title={t("outstandingReceivables")}
          value={money(financial.outstanding)}
          description={t("unpaidBalances")}
        />
        <FinancialSummaryCard
          icon={ExclamationTriangleIcon}
          tone="error"
          title={t("overdueInvoices")}
          value={money(financial.overdue)}
          description={t("overdueCount", { count: financial.overdueCount })}
        />
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 wide:grid-cols-8">
        <StatisticsCard
          icon={BuildingOutlineIcon}
          title={t("properties")}
          value={overview.propertyCount}
          href={link("/properties")}
        />
        <StatisticsCard
          icon={BuildingStorefrontIcon}
          title={t("totalRooms")}
          value={rooms}
          href={link("/rooms")}
        />
        <StatisticsCard
          icon={CheckCircleIcon}
          title={t("available")}
          value={available}
          href={link("/rooms?status=available")}
        />
        <StatisticsCard
          icon={KeyIcon}
          title={t("occupied")}
          value={occupied}
          description={t("occupancyRate", { rate })}
          href={link("/rooms?status=occupied")}
        />
        <StatisticsCard
          icon={CalendarDaysIcon}
          title={t("reserved")}
          value={reserved}
          href={link("/rooms")}
        />
        <StatisticsCard
          icon={WrenchScrewdriverIcon}
          title={t("maintenance")}
          value={maintenance}
          href={link("/rooms?status=maintenance")}
        />
        <StatisticsCard
          icon={UsersIcon}
          title={t("activeTenants")}
          value={occupied}
          href={link("/tenants")}
        />
        <StatisticsCard
          icon={UserPlusIcon}
          title={t("newTenants")}
          value={overview.newTenants}
          description={t("thisMonth")}
          href={link("/tenants")}
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-12">
        <MonthlyCollectionsChart
          months={finance.months}
          currency={financial.currency}
        />
        <RoomStatusChart
          rate={rate}
          counts={{
            occupied,
            available,
            reserved: reserved,
            maintenance,
          }}
        />
        <OutstandingBalanceChart
          months={finance.months}
          currency={financial.currency}
        />
        <OccupancyTrendChart months={finance.months} />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <RecentPayments rows={finance.payments} />
        <OverdueInvoices rows={finance.invoices} />
        <ExpiringContracts rows={finance.contracts} />
        <RecentActivities rows={finance.activities} />
      </div>
      <MaintenanceRequests rows={finance.maintenance} />
    </div>
  );
}
