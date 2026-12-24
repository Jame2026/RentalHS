import { useLocale } from "next-intl";
import type { ReportChart } from "@/shared/types/report.types";
import { localName } from "@/shared/utils/localized";
import { formatReportValue, textOf } from "@/shared/utils/report-text";

// One bar per row. The table below holds the same counts, so the bars are
// hidden from screen readers.
export function ReportStackedChart({
  chart,
}: {
  chart: Extract<ReportChart, { kind: "stacked" }>;
}) {
  const locale = useLocale();
  const { series, rows } = chart;
  return (
    <section className="panel p-5">
      <h2 className="mb-3 font-semibold khmer-safe">
        {textOf(chart.title, locale)}
      </h2>
      <ul className="grid gap-3">
        {rows.map((row) => (
          <li key={row.id}>
            <div className="mb-1 flex justify-between gap-3 text-sm font-semibold">
              <span className="min-w-0 break-words khmer-safe">
                {localName(row.property ?? "", row.propertyKm, locale)}
              </span>
              <span className="tabular-nums">
                {formatReportValue("percent", row.occupancy, null, locale).main}
              </span>
            </div>
            <div
              aria-hidden="true"
              className="flex h-3.5 gap-0.5 overflow-hidden rounded bg-base-200"
            >
              {series.map(({ key, label, color }) => {
                const count = Number(row[key] ?? 0);
                if (!count) return null;
                return (
                  <span
                    key={key}
                    data-series={key}
                    title={`${textOf(label, locale)}: ${count}`}
                    className="rounded-sm"
                    style={{
                      width: `${(100 * count) / Number(row.rooms)}%`,
                      backgroundColor: color,
                    }}
                  />
                );
              })}
            </div>
          </li>
        ))}
      </ul>
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-secondary-text">
        {series.map(({ key, label, color }) => (
          <li key={key} className="flex items-center gap-2 khmer-safe">
            <span
              aria-hidden="true"
              className="size-3 rounded-sm"
              style={{ backgroundColor: color }}
            />
            {textOf(label, locale)}
          </li>
        ))}
      </ul>
    </section>
  );
}
