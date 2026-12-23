"use client";
import Image from "next/image";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { InventoryRow } from "@/shared/types/inventory.types";
import { formatStock } from "@/shared/utils/stock";
import { Badge } from "@/frontend/components/ui/Badge";
import { Button } from "@/frontend/components/ui/Button";
import { Dropdown, dropdownItem } from "@/frontend/components/ui/Dropdown";
import { formatMinor } from "@/frontend/features/billing/utils/billing-format";
import { EllipsisVerticalIcon } from "@/frontend/lib/icons";

export function InventoryTable({
  rows,
  showProperty,
  onUse,
  onBuy,
  onEdit,
  onAdjust,
  onArchive,
  onRestore,
}: {
  rows: InventoryRow[];
  showProperty: boolean;
  onUse: (item: InventoryRow) => void;
  onBuy: (item: InventoryRow) => void;
  onEdit: (item: InventoryRow) => void;
  onAdjust: (item: InventoryRow) => void;
  onArchive: (item: InventoryRow) => void;
  onRestore: (item: InventoryRow) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();

  return (
    <div className="overflow-x-auto">
      <table className="table w-full">
        <thead>
          <tr className="text-xs uppercase tracking-wide text-secondary-text">
            <th>{t("invColItem")}</th>
            <th>{t("invColCategory")}</th>
            {showProperty && <th>{t("invProperty")}</th>}
            <th className="text-right">{t("invColOnHand")}</th>
            <th className="text-right">{t("invColAvgCost")}</th>
            <th className="text-right">{t("invColValue")}</th>
            <th className="text-right">{t("invColActions")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((item) => {
            const href = `/${locale}/inventory/${item.id}`;
            return (
              <tr
                key={item.id}
                className="border-base-200 hover:bg-base-200/40"
              >
                <td className="font-medium">
                  <div className="flex items-center gap-2">
                    {item.image && (
                      <Image
                        unoptimized
                        src={item.image}
                        alt=""
                        width={44}
                        height={44}
                        className="rounded"
                      />
                    )}
                    <Link
                      href={href}
                      className="link-hover font-semibold khmer-safe"
                    >
                      {item.name}
                      <span className="block text-xs text-secondary-text">
                        {[item.sku, item.storageLocation]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </Link>
                    {item.archived && (
                      <Badge tone="neutral">{t("invArchivedBadge")}</Badge>
                    )}
                  </div>
                </td>
                <td className="text-secondary-text khmer-safe">
                  {item.category}
                </td>
                {showProperty && (
                  <td className="text-secondary-text khmer-safe">
                    {item.property}
                  </td>
                )}
                <td className="text-right tabular-nums whitespace-nowrap">
                  <span className="inline-flex items-center justify-end gap-2">
                    <span>
                      {formatStock(item.quantity)} {item.unit}
                    </span>
                    {!item.archived && item.low && (
                      <Badge tone="error">{t("invLowBadge")}</Badge>
                    )}
                  </span>
                </td>
                <td className="text-right tabular-nums whitespace-nowrap">
                  {item.averageMinor !== null
                    ? formatMinor(item.averageMinor, item.currency)
                    : t("invNoCostAccess")}
                </td>
                <td className="text-right font-semibold tabular-nums whitespace-nowrap">
                  {item.valueMinor !== null
                    ? formatMinor(item.valueMinor, item.currency)
                    : t("invNoCostAccess")}
                </td>
                <td className="text-right whitespace-nowrap">
                  <div className="inline-flex items-center justify-end gap-1">
                    {item.can.use && (
                      <Button
                        className="btn-ghost btn-xs"
                        onClick={() => onUse(item)}
                      >
                        {t("invUseInRoom")}
                      </Button>
                    )}
                    {item.can.manage && !item.archived && (
                      <Button
                        className="btn-ghost btn-xs"
                        onClick={() => onBuy(item)}
                      >
                        {t("invBuyStock")}
                      </Button>
                    )}
                    <Dropdown
                      label={t("invMoreActions")}
                      strategy="fixed"
                      triggerClassName="btn btn-ghost btn-xs btn-square"
                      panelClassName="w-44"
                      trigger={
                        <EllipsisVerticalIcon
                          aria-hidden="true"
                          className="size-4"
                        />
                      }
                    >
                      {(close) => (
                        <div className="grid">
                          {item.can.manage && !item.archived && (
                            <button
                              type="button"
                              className={dropdownItem}
                              onClick={() => {
                                close();
                                onEdit(item);
                              }}
                            >
                              {t("invEdit")}
                            </button>
                          )}
                          {item.can.adjust && (
                            <button
                              type="button"
                              className={dropdownItem}
                              onClick={() => {
                                close();
                                onAdjust(item);
                              }}
                            >
                              {t("invAdjustStock")}
                            </button>
                          )}
                          <Link
                            href={href}
                            className={dropdownItem}
                            onClick={close}
                          >
                            {t("invHistory")}
                          </Link>
                          {item.can.manage &&
                            (item.archived ? (
                              <button
                                type="button"
                                className={dropdownItem}
                                onClick={() => {
                                  close();
                                  onRestore(item);
                                }}
                              >
                                {t("invRestore")}
                              </button>
                            ) : (
                              <button
                                type="button"
                                className={`${dropdownItem} text-error-text`}
                                onClick={() => {
                                  close();
                                  onArchive(item);
                                }}
                              >
                                {t("invArchive")}
                              </button>
                            ))}
                        </div>
                      )}
                    </Dropdown>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
