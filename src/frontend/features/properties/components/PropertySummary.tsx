import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { PropertyDetail } from "@/shared/types/property.types";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";
import {
  BuildingStorefrontIcon,
  ChartBarIcon,
  CheckIcon,
  InformationCircleIcon,
  KeyIcon,
  WrenchScrewdriverIcon,
} from "@/frontend/lib/icons";
import type { NavIcon } from "@/frontend/lib/navigation";

function Card({
  icon: Icon,
  tint,
  label,
  children,
}: {
  icon: NavIcon;
  tint: string;
  label: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="panel flex items-center gap-4 p-4">
      <span
        className={`grid size-11 shrink-0 place-items-center rounded-lg ${tint}`}
      >
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <div className="min-w-0">
        <dt className="caps flex items-center gap-1 text-[11px] font-semibold text-secondary-text khmer-safe">
          {label}
        </dt>
        <dd>{children}</dd>
      </div>
    </div>
  );
}

const value = "text-xl font-semibold tabular-nums";

export function PropertySummary({ property }: { property: PropertyDetail }) {
  const t = useTranslations();
  const { summary, rentRoll } = property;
  const totals = rentRoll?.length
    ? rentRoll
    : [{ currency: "USD" as const, totalMinor: "0" }];
  return (
    <dl
      aria-label={t("propSummary")}
      className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-3 ${rentRoll ? "xl:grid-cols-5" : "xl:grid-cols-4"}`}
    >
      <Card
        icon={BuildingStorefrontIcon}
        tint="bg-base-200 text-secondary-text"
        label={t("rooms")}
      >
        <span className={value}>{summary.rooms}</span>
      </Card>
      <Card
        icon={KeyIcon}
        tint="bg-tint-info text-info-text"
        label={t("occupied")}
      >
        <span className={value}>{summary.occupied}</span>
      </Card>
      <Card
        icon={CheckIcon}
        tint="bg-tint-success text-success-text"
        label={t("available")}
      >
        <span className={value}>{summary.available}</span>
      </Card>
      {summary.reserved > 0 && (
        <Card
          icon={KeyIcon}
          tint="bg-tint-info text-info-text"
          label={t("reserved")}
        >
          <span className={value}>{summary.reserved}</span>
        </Card>
      )}
      <Card
        icon={WrenchScrewdriverIcon}
        tint="bg-tint-warning text-warning-text"
        label={t("maintenance")}
      >
        <span className={value}>{summary.maintenance}</span>
      </Card>
      {rentRoll && (
        <Card
          icon={ChartBarIcon}
          tint="bg-tint-primary text-primary-text"
          label={
            <>
              {t("propRentRoll")}
              <button
                type="button"
                className="tooltip tooltip-left cursor-help before:max-w-48 before:normal-case"
                data-tip={t("propRentRollHint")}
                aria-label={t("propRentRollHint")}
              >
                <InformationCircleIcon aria-hidden="true" className="size-4" />
              </button>
            </>
          }
        >
          {/* One total for each currency. They are never added together. */}
          {totals.map(({ currency, totalMinor }) => (
            <span key={currency} className={"block " + value}>
              {formatLedgerMoney(totalMinor, currency)}
            </span>
          ))}
          <span className="block text-xs text-secondary-text khmer-safe">
            {t("propOccupancy", { rate: String(summary.occupancy) })}
          </span>
        </Card>
      )}
    </dl>
  );
}
