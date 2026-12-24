"use client";
import { useLocale } from "next-intl";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ReportColumnType } from "@/shared/types/report.types";
import {
  formatReportLabel,
  formatReportValue,
} from "@/shared/utils/report-text";
import {
  axisTick,
  chartColors,
  tooltipStyle,
} from "@/frontend/features/dashboard/components/chart-theme";
import { formatMoney } from "@/frontend/utils/format-currency";

// One series, so the title names it and no legend is needed. The table below
// holds the exact figures.
export function ReportChart({
  title,
  type,
  points,
}: {
  title: string;
  type: ReportColumnType;
  points: { label: string; value: string }[];
}) {
  const locale = useLocale();
  // Bar heights only. The shown amounts come from the exact text.
  const scale = type === "money" ? 100 : 1;
  const data = points.map((point) => ({
    ...point,
    height: Number(point.value) / scale,
  }));
  return (
    <section className="panel p-5" aria-label={title}>
      <h2 className="mb-3 font-semibold khmer-safe">{title}</h2>
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ left: 0, right: 8 }}>
            <CartesianGrid vertical={false} stroke={chartColors.grid} />
            <XAxis
              dataKey="label"
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              tickFormatter={(label: string) =>
                formatReportLabel(label, locale)
              }
            />
            <YAxis
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              width={56}
              tickFormatter={(value: number) =>
                type === "money"
                  ? formatMoney(value, "USD", { compact: true })
                  : value.toLocaleString("en-US")
              }
            />
            <Tooltip
              contentStyle={tooltipStyle}
              cursor={{ fill: "var(--color-base-200)" }}
              labelFormatter={(label) =>
                formatReportLabel(String(label), locale)
              }
              formatter={(_height, _name, item) =>
                formatReportValue(type, item.payload.value, null, locale).main
              }
            />
            <Bar
              dataKey="height"
              name={title}
              fill="var(--color-primary)"
              radius={[4, 4, 0, 0]}
              maxBarSize={28}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
