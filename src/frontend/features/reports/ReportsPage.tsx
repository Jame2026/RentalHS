import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { reportGroups } from "@/shared/constants/reports";
import type { ReportCard } from "@/shared/types/report.types";
import { textOf } from "@/shared/utils/report-text";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Badge } from "@/frontend/components/ui/Badge";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { ChartBarIcon } from "@/frontend/lib/icons";

// Drawn from the reports the API lists for this user. A new report only needs
// an entry in src/shared/constants/reports.ts.
export function ReportsPage({ reports }: { reports: ReportCard[] }) {
  const t = useTranslations();
  const locale = useLocale();
  const groups = reportGroups
    .map((group) => ({
      ...group,
      cards: reports.filter((report) => report.group === group.key),
    }))
    .filter(({ cards }) => cards.length > 0);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader
        title={t("repTitle")}
        subtitle={<span className="khmer-safe">{t("repSubtitle")}</span>}
      />
      {!groups.length && (
        <div className="panel">
          <EmptyState>{t("repNone")}</EmptyState>
        </div>
      )}
      {groups.map(({ key, title, cards }) => (
        <section key={key} aria-labelledby={"reports-" + key}>
          <h2
            id={"reports-" + key}
            className="caps mb-3 text-xs font-semibold text-secondary-text khmer-safe"
          >
            {textOf(title, locale)}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((report) => (
              <li key={report.key}>
                <Card report={report} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Card({ report }: { report: ReportCard }) {
  const t = useTranslations();
  const locale = useLocale();
  const content = (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-tint-primary text-primary-text">
        <ChartBarIcon aria-hidden="true" className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-2">
          <span className="font-semibold khmer-safe">
            {textOf(report.title, locale)}
          </span>
          {!report.ready && (
            <Badge
              tone="neutral"
              className="h-auto min-h-5 shrink-0 whitespace-nowrap"
            >
              {t("repSoon")}
            </Badge>
          )}
        </span>
        <span className="mt-0.5 line-clamp-2 text-sm text-secondary-text khmer-safe">
          {textOf(report.description, locale)}
        </span>
      </span>
    </>
  );
  const box = "panel flex h-full items-start gap-3 p-4";
  if (!report.ready) return <div className={box}>{content}</div>;
  return (
    <Link
      href={`/${locale}${report.route}`}
      prefetch={false}
      className={`${box} transition hover:border-primary hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary`}
    >
      {content}
    </Link>
  );
}
