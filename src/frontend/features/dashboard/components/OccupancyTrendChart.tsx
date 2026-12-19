"use client";
import { useLocale, useTranslations } from "next-intl";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { MonthPoint } from "@/shared/types/dashboard.types";
import { formatMonthLabel } from "@/shared/utils/date";
import { ChartCard } from "./ChartCard";
import { axisTick, chartColors, tooltipStyle } from "./chart-theme";

export function OccupancyTrendChart({ months }: { months: MonthPoint[] }) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <ChartCard title={t("occupancyTrend")} className="lg:col-span-4">
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={months} margin={{ left: 0, right: 8, top: 8 }}>
            <CartesianGrid vertical={false} stroke={chartColors.grid} />
            <XAxis
              dataKey="month"
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
              minTickGap={16}
              tickFormatter={(month: string) => formatMonthLabel(month, locale)}
            />
            <YAxis
              domain={[0, 100]}
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              width={44}
              tickFormatter={(value: number) => value + "%"}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(value) => Number(value).toFixed(1) + "%"}
              labelFormatter={(month) =>
                formatMonthLabel(String(month), locale)
              }
            />
            <Area
              type="monotone"
              dataKey="occupancy"
              name={t("occupancy")}
              stroke={chartColors.trend}
              strokeWidth={2}
              fill={chartColors.trend}
              fillOpacity={0.08}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
