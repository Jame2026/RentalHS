"use client";
import { useTranslations } from "next-intl";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { ChartCard } from "./ChartCard";
import { chartColors, tooltipStyle } from "./chart-theme";

export type RoomCounts = {
  occupied: number;
  available: number;
  reserved: number;
  maintenance: number;
};

const segments = [
  { key: "occupied", label: "occupied", color: chartColors.occupied },
  { key: "available", label: "available", color: chartColors.available },
  { key: "reserved", label: "reserved", color: chartColors.reserved },
  { key: "maintenance", label: "maintenance", color: chartColors.maintenance },
] as const;

export function RoomStatusChart({
  counts,
  rate,
}: {
  counts: RoomCounts;
  rate: string;
}) {
  const t = useTranslations();
  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
  const data = segments.map(({ key, label, color }) => ({
    name: t(label),
    value: counts[key],
    color,
  }));
  return (
    <ChartCard
      title={t("roomStatus")}
      className="lg:col-span-4"
      aside={
        <span className="text-xs text-secondary-text">
          {t("occupiedRate", { rate })}
        </span>
      }
    >
      {total ? (
        <>
          <div className="relative h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="68%"
                  outerRadius="95%"
                  paddingAngle={1}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {data.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
              <span className="text-[26px] font-semibold tabular-nums">
                {total}
              </span>
              <span className="text-xs text-secondary-text">
                {t("totalRooms")}
              </span>
            </div>
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-2 text-sm">
            {data.map((entry) => (
              <li key={entry.name} className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="size-3 shrink-0 rounded-sm"
                  style={{ background: entry.color }}
                />
                <span className="truncate khmer-safe">{entry.name}</span>
                <span className="ml-auto font-semibold tabular-nums">
                  {entry.value}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <EmptyState>{t("noRooms")}</EmptyState>
      )}
    </ChartCard>
  );
}
