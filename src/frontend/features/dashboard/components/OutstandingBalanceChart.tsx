"use client";
import { useLocale, useTranslations } from "next-intl";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Currency } from "@/shared/types/currency.types";
import type { MonthPoint } from "@/shared/types/dashboard.types";
import { formatMonthLabel } from "@/shared/utils/date";
import { formatMoney } from "@/frontend/utils/format-currency";
import { ChartCard, RangeSelect } from "./ChartCard";
import { axisTick, chartColors, tooltipStyle } from "./chart-theme";
import { useMonthRange } from "./useMonthRange";

export function OutstandingBalanceChart({
  months,
  currency,
}: {
  months: MonthPoint[];
  currency: Currency;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { range, setRange, data, options, label } = useMonthRange(months);
  return (
    <ChartCard
      title={t("outstandingByMonth")}
      className="lg:col-span-8"
      aside={
        <RangeSelect
          value={range}
          onChange={setRange}
          options={options}
          label={label}
        />
      }
    >
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ left: 8, right: 8 }}>
            <CartesianGrid vertical={false} stroke={chartColors.grid} />
            <XAxis
              dataKey="month"
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              tickFormatter={(month: string) => formatMonthLabel(month, locale)}
            />
            <YAxis
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              width={64}
              tickFormatter={(value: number) =>
                formatMoney(value, currency, { compact: true })
              }
            />
            <Tooltip
              contentStyle={tooltipStyle}
              cursor={{ fill: "var(--color-base-200)" }}
              formatter={(value) => formatMoney(Number(value), currency)}
              labelFormatter={(month) =>
                formatMonthLabel(String(month), locale)
              }
            />
            <Bar
              dataKey="outstanding"
              name={t("outstanding")}
              fill={chartColors.outstanding}
              radius={[4, 4, 0, 0]}
              maxBarSize={28}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
