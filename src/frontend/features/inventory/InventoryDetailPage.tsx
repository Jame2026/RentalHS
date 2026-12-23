"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type {
  InventoryActionResult,
  InventoryDetail,
  MovementRow,
} from "@/shared/types/inventory.types";
import { formatStock } from "@/shared/utils/stock";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Alert } from "@/frontend/components/ui/Alert";
import { Badge, type BadgeTone } from "@/frontend/components/ui/Badge";
import { Button } from "@/frontend/components/ui/Button";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { formatMinor } from "@/frontend/features/billing/utils/billing-format";
import { LedgerPagination } from "@/frontend/features/tenant-ledger/components/LedgerPagination";
import { ArrowLeftIcon } from "@/frontend/lib/icons";
import { AdjustStockModal } from "./components/AdjustStockModal";
import { BuyStockModal } from "./components/BuyStockModal";
import { ItemFormModal } from "./components/ItemFormModal";
import { ReverseMovementModal } from "./components/ReverseMovementModal";
import { UseStockModal } from "./components/UseStockModal";

const typeTone: Record<MovementRow["type"], BadgeTone> = {
  opening: "success",
  transfer: "info",
  returned: "success",
  purchase: "success",
  usage: "info",
  adjustment: "warning",
  reversal: "error",
};

export function InventoryDetailPage({ item }: { item: InventoryDetail }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState<
    | { kind: "buy" }
    | { kind: "use" }
    | { kind: "adjust" }
    | { kind: "edit" }
    | { kind: "transfer" }
    | { kind: "reverse" | "return"; movement: MovementRow }
    | null
  >(null);

  function goToPage(page: number) {
    const params = new URLSearchParams();
    if (page > 1) params.set("page", String(page));
    const search = params.toString();
    startTransition(() =>
      router.push(search ? `${pathname}?${search}` : pathname, {
        scroll: false,
      }),
    );
  }

  function saved(_result: InventoryActionResult, noticeKey: string) {
    setDialog(null);
    setNotice(t(noticeKey));
    startTransition(() => router.refresh());
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <div>
        <Link
          href={`/${locale}/inventory`}
          className="btn btn-ghost btn-sm gap-1 px-2"
        >
          <ArrowLeftIcon aria-hidden="true" className="size-4" />
          {t("invBackToInventory")}
        </Link>
      </div>

      <PageHeader
        title={item.name}
        subtitle={[
          item.sku,
          item.category,
          item.subcategory,
          item.brand,
          item.property,
          item.storageLocation,
          item.barcode,
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {item.can.manage && !item.archived && item.quantity !== "0" && (
              <Button
                className="btn-outline"
                onClick={() => setDialog({ kind: "transfer" })}
              >
                {t("invTransfer")}
              </Button>
            )}
            {item.can.use && (
              <Button
                className="btn-outline"
                onClick={() => setDialog({ kind: "use" })}
              >
                {t("invUseInRoom")}
              </Button>
            )}
            {item.can.manage && !item.archived && (
              <Button
                className="btn-primary"
                onClick={() => setDialog({ kind: "buy" })}
              >
                {t("invBuyStock")}
              </Button>
            )}
            {item.can.adjust && (
              <Button
                className="btn-outline"
                onClick={() => setDialog({ kind: "adjust" })}
              >
                {t("invAdjustStock")}
              </Button>
            )}
            {item.can.manage && !item.archived && (
              <Button
                className="btn-ghost"
                onClick={() => setDialog({ kind: "edit" })}
              >
                {t("invEdit")}
              </Button>
            )}
          </div>
        }
      />

      {notice && <Alert tone="success">{notice}</Alert>}

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="panel grid gap-1 p-4">
          <span className="text-xs font-medium uppercase tracking-wide text-secondary-text">
            {t("invColOnHand")}
          </span>
          <div className="flex items-center gap-2 text-2xl font-bold tabular-nums">
            <span>
              {formatStock(item.quantity)} {item.unit}
            </span>
            {!item.archived && item.low && (
              <Badge tone="error">{t("invLowBadge")}</Badge>
            )}
          </div>
        </div>

        <div className="panel grid gap-1 p-4">
          <span className="text-xs font-medium uppercase tracking-wide text-secondary-text">
            {t("invColAvgCost")}
          </span>
          <span className="text-2xl font-bold tabular-nums">
            {item.averageMinor !== null
              ? formatMinor(item.averageMinor, item.currency)
              : t("invNoCostAccess")}
          </span>
        </div>

        <div className="panel grid gap-1 p-4">
          <span className="text-xs font-medium uppercase tracking-wide text-secondary-text">
            {t("invColValue")}
          </span>
          <span className="text-2xl font-bold tabular-nums">
            {item.valueMinor !== null
              ? formatMinor(item.valueMinor, item.currency)
              : t("invNoCostAccess")}
          </span>
        </div>
      </section>

      <section
        aria-label={t("invHistoryTitle")}
        aria-busy={pending}
        className="panel min-w-0 overflow-hidden"
      >
        <div className="border-b border-base-300 px-4 py-3">
          <h2 className="text-lg font-semibold">{t("invHistoryTitle")}</h2>
          <p className="text-sm text-secondary-text">
            {t("invHistorySubtitle")}
          </p>
        </div>

        <div className={pending ? "opacity-60" : ""}>
          {item.movements.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="table w-full">
                <thead>
                  <tr className="text-xs uppercase tracking-wide text-secondary-text">
                    <th>{t("invColDate")}</th>
                    <th>{t("invColType")}</th>
                    <th className="text-right">{t("invColQty")}</th>
                    <th className="text-right">{t("invColCost")}</th>
                    <th>{t("invColLink")}</th>
                    <th>{t("invColUser")}</th>
                    <th className="text-right">{t("invColBalance")}</th>
                    <th className="text-right">{t("invColActions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {item.movements.map((move) => {
                    const highlighted = item.highlighted === move.id;
                    const positive = !move.quantity.startsWith("-");
                    return (
                      <tr
                        key={move.id}
                        className={`border-base-200 ${highlighted ? "bg-tint-primary/40" : ""}`}
                      >
                        <td className="whitespace-nowrap tabular-nums">
                          {move.date}
                        </td>
                        <td>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone={typeTone[move.type]}>
                              {t("invType_" + move.type)}
                            </Badge>
                            {move.reversed && (
                              <Badge tone="neutral">
                                {t("invReversedBadge")}
                              </Badge>
                            )}
                            {move.reversedType && (
                              <span className="text-xs text-secondary-text">
                                {t("invReversalOf", {
                                  type: t("invType_" + move.reversedType),
                                })}
                              </span>
                            )}
                          </div>
                          {(move.reason || move.notes) && (
                            <p className="mt-0.5 text-xs text-secondary-text khmer-safe">
                              {move.type === "transfer"
                                ? [move.notes || "—", move.reason].join(" → ")
                                : move.type === "adjustment"
                                  ? [t("invReason_" + move.reason), move.notes]
                                      .filter(Boolean)
                                      .join(" · ")
                                  : move.reason || move.notes}
                            </p>
                          )}
                        </td>
                        <td
                          className={`text-right font-medium tabular-nums whitespace-nowrap ${positive ? "text-success-text" : "text-error-text"}`}
                        >
                          {positive ? "+" : ""}
                          {formatStock(move.quantity)} {item.unit}
                        </td>
                        <td className="text-right tabular-nums whitespace-nowrap">
                          {move.costMinor !== null
                            ? formatMinor(move.costMinor, item.currency)
                            : t("invNoCostAccess")}
                        </td>
                        <td className="whitespace-nowrap text-sm">
                          {move.room && (
                            <Link
                              href={`/${locale}/rooms/${move.room.id}`}
                              className="link link-hover"
                            >
                              {t("invRoomLink", { unit: move.room.unit })}
                            </Link>
                          )}
                          {move.hasExpense && (
                            <Link
                              href={`/${locale}/expenses`}
                              className="link link-primary"
                            >
                              {t("invExpenseLink")}
                            </Link>
                          )}
                          {!move.room && !move.hasExpense && "—"}
                        </td>
                        <td className="text-sm text-secondary-text khmer-safe">
                          {move.user || "—"}
                        </td>
                        <td className="text-right font-semibold tabular-nums whitespace-nowrap">
                          {formatStock(move.balance)} {item.unit}
                        </td>
                        <td className="text-right whitespace-nowrap">
                          {move.canReverse && move.type === "usage" && (
                            <Button
                              className="btn-outline btn-xs"
                              onClick={() =>
                                setDialog({ kind: "return", movement: move })
                              }
                            >
                              {t("invReturn")}
                            </Button>
                          )}
                          {move.canReverse && (
                            <Button
                              className="btn-ghost btn-xs text-error-text"
                              onClick={() =>
                                setDialog({ kind: "reverse", movement: move })
                              }
                            >
                              {t("invReverse")}
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState>{t("invHistoryEmpty")}</EmptyState>
          )}
        </div>

        {item.total > 0 && (
          <LedgerPagination
            page={item.page}
            limit={item.limit}
            total={item.total}
            showingKey="invHistoryShowing"
            onChange={({ page }) => goToPage(page ?? 1)}
          />
        )}
      </section>

      {dialog?.kind === "buy" && (
        <BuyStockModal
          item={item}
          onClose={() => setDialog(null)}
          onSaved={saved}
        />
      )}
      {dialog?.kind === "use" && (
        <UseStockModal
          item={item}
          onClose={() => setDialog(null)}
          onSaved={saved}
        />
      )}
      {dialog?.kind === "adjust" && (
        <AdjustStockModal
          item={item}
          onClose={() => setDialog(null)}
          onSaved={saved}
        />
      )}
      {dialog?.kind === "edit" && (
        <ItemFormModal
          item={item}
          properties={[
            {
              id: item.propertyId,
              name: item.property,
              currency: item.currency,
            },
          ]}
          categories={item.categories}
          onClose={() => setDialog(null)}
          onSaved={saved}
        />
      )}
      {dialog?.kind === "transfer" && (
        <ReverseMovementModal
          itemId={item.id}
          propertyId={item.propertyId}
          from={item.storageLocation}
          onClose={() => setDialog(null)}
          onSaved={saved}
        />
      )}
      {(dialog?.kind === "return" || dialog?.kind === "reverse") && (
        <ReverseMovementModal
          returning={dialog.kind === "return"}
          itemId={item.id}
          movement={dialog.movement}
          onClose={() => setDialog(null)}
          onSaved={saved}
        />
      )}
    </div>
  );
}
