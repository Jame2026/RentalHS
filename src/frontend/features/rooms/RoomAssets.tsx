"use client";
import { assetCategoryLabel } from "@/shared/schemas/asset.schema";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { AssetRow } from "@/shared/types/asset.types";
import { Badge } from "@/frontend/components/ui/Badge";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { conditionTone } from "../inventory/components/AssetsPanel";

/** Equipment and furniture recorded in one room. Changes happen in Inventory. */
export function RoomAssets({ assets }: { assets: AssetRow[] }) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <section aria-labelledby="room-assets" className="panel min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-base-300 p-4 sm:px-5">
        <h2 id="room-assets" className="text-lg khmer-safe">
          {t("roomAssetsTitle")} ({assets.length})
        </h2>
        <Link
          className="btn btn-sm border-base-300 bg-base-100"
          href={`/${locale}/inventory?tab=assets`}
        >
          {t("roomAssetsManage")}
        </Link>
      </div>
      {assets.length ? (
        <ul className="divide-y divide-base-300">
          {assets.map((asset) => (
            <li
              key={asset.id}
              className="flex flex-wrap items-center gap-3 p-4 text-sm sm:px-5"
            >
              <div className="min-w-0 flex-auto basis-48">
                <p className="font-semibold break-words khmer-safe">
                  {asset.name}
                </p>
                <p className="text-secondary-text khmer-safe">
                  {[
                    assetCategoryLabel(asset.category, t),
                    asset.brand,
                    asset.assetTag,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <span className="tabular-nums text-secondary-text">
                × {asset.quantity}
              </span>
              <Badge tone={conditionTone[asset.condition]}>
                {t("assetCondition_" + asset.condition)}
              </Badge>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState>{t("roomAssetsEmpty")}</EmptyState>
      )}
    </section>
  );
}
