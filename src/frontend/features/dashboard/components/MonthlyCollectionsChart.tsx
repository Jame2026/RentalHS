"use client";
import { useLocale, useTranslations } from "next-intl";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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

export function MonthlyCollectionsChart({
  months,
  currency,
}: {
  months: MonthPoint[];
  currency: Currency;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { range, setRange, data, options, label } = useMonthRange(months);
  const money = (value: unknown) => formatMoney(Number(value), currency);
  return (
    <ChartCard
      title={t("collectionsVsBillings")}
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
      <div className="h-80">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barGap={4} margin={{ left: 8, right: 8 }}>
            <CartesianGrid vertical={false} stroke={chartColors.grid} />
            <XAxis
              dataKey="month"
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              angle={-30}
              textAnchor="end"
              height={56}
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
              formatter={money}
              labelFormatter={(month) =>
                formatMonthLabel(String(month), locale)
              }
            />
            <Legend
              verticalAlign="top"
              align="center"
              iconType="square"
              itemSorter={(item) => (item.dataKey === "collected" ? 0 : 1)}
              formatter={(value) => (
                <span className="text-xs text-base-content">{value}</span>
              )}
            />
            <Bar
              dataKey="collected"
              name={t("collected")}
              fill={chartColors.collected}
              radius={[4, 4, 0, 0]}
              maxBarSize={22}
            />
            <Bar
              dataKey="billed"
              name={t("billed")}
              fill={chartColors.billed}
              radius={[4, 4, 0, 0]}
              maxBarSize={22}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
