"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type {
  InventoryActionResult,
  InventoryList,
  InventoryRow,
} from "@/shared/types/inventory.types";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { Modal } from "@/frontend/components/ui/Modal";
import { LedgerPagination } from "@/frontend/features/tenant-ledger/components/LedgerPagination";
import { PlusIcon, WalletIcon } from "@/frontend/lib/icons";
import {
  archiveInventoryItem,
  errorMessageKey,
  restoreInventoryItem,
} from "./api/inventory.api";
import type { AssetRow } from "@/shared/types/asset.types";
import { AdjustStockModal } from "./components/AdjustStockModal";
import {
  AssetFormModal,
  type AssetRoomOption,
} from "./components/AssetFormModal";
import { AssetsPanel } from "./components/AssetsPanel";
import { BuyStockModal } from "./components/BuyStockModal";
import {
  InventoryFilters,
  type InventoryFilterValues,
} from "./components/InventoryFilters";
import { InventorySummaryCards } from "./components/InventorySummaryCards";
import { InventoryTable } from "./components/InventoryTable";
import { ItemFormModal } from "./components/ItemFormModal";
import { UseStockModal } from "./components/UseStockModal";

type Dialog =
  | { kind: "create" }
  | { kind: "createAsset" }
  | { kind: "edit"; item: InventoryRow }
  | { kind: "buy"; item: InventoryRow }
  | { kind: "use"; item: InventoryRow }
  | { kind: "adjust"; item: InventoryRow }
  | { kind: "archive"; item: InventoryRow }
  | { kind: "restore"; item: InventoryRow };

export function InventoryPage({
  list,
  filters,
  assetRooms = [],
  assets = [],
  tab = "stock",
}: {
  /** Consumable stock, or equipment and furniture that stay in the property. */
  tab?: "stock" | "assets";
  list: InventoryList;
  filters: InventoryFilterValues;
  assetRooms?: AssetRoomOption[];
  assets?: AssetRow[];
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);

  const hasFilters = !!(
    filters.q ||
    filters.category ||
    filters.property ||
    filters.low ||
    filters.archived
  );

  function navigate(next: Partial<InventoryFilterValues> & { page?: number }) {
    const merged = { ...filters, page: 1, ...next };
    const params = new URLSearchParams();
    if (merged.q) params.set("q", merged.q);
    if (merged.category) params.set("category", merged.category);
    if (merged.property) params.set("property", merged.property);
    if (merged.low) params.set("low", "1");
    if (merged.archived) params.set("archived", "1");
    if (merged.page > 1) params.set("page", String(merged.page));
    const search = params.toString();
    startTransition(() =>
      router.push(search ? `${pathname}?${search}` : pathname, {
        scroll: false,
      }),
    );
  }

  function resetFilters() {
    navigate({
      q: "",
      category: "",
      property: "",
      low: false,
      archived: false,
      page: 1,
    });
  }

  function saved(_result: InventoryActionResult, noticeKey: string) {
    setDialog(null);
    setActionError("");
    setNotice(t(noticeKey));
    startTransition(() => router.refresh());
  }

  async function confirmArchive(item: InventoryRow, archive: boolean) {
    if (busy) return;
    setActionError("");
    setBusy(true);
    try {
      const result = archive
        ? await archiveInventoryItem(item.id)
        : await restoreInventoryItem(item.id);
      saved(result, archive ? "invArchived" : "invRestored");
    } catch (err) {
      setActionError(t(errorMessageKey(err)));
    } finally {
      setBusy(false);
    }
  }

  const close = () => {
    setActionError("");
    setDialog(null);
  };
  const canAdd = list.managed.length > 0;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageHeader
        title={t("inventory")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {list.canSeeExpenses && (
              <Link href={`/${locale}/expenses`} className="btn btn-outline">
                <WalletIcon aria-hidden="true" className="size-4" />
                {t("invExpensesLink")}
              </Link>
            )}
            {canAdd && (
              <Button
                className="btn-primary"
                onClick={() => {
                  setNotice("");
                  setDialog({
                    kind: tab === "assets" ? "createAsset" : "create",
                  });
                }}
              >
                <PlusIcon aria-hidden="true" className="size-4" />
                {t(tab === "assets" ? "assetAdd" : "invAddItem")}
              </Button>
            )}
          </div>
        }
      />

      {list.demo && <Alert tone="info">{t("invDemo")}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}

      <nav aria-label={t("inventory")} className="flex flex-wrap gap-2">
        {(["stock", "assets"] as const).map((value) => (
          <Link
            key={value}
            href={value === "assets" ? pathname + "?tab=assets" : pathname}
            aria-current={tab === value ? "page" : undefined}
            className={`btn btn-sm ${tab === value ? "btn-primary" : "border-base-300 bg-base-100"}`}
          >
            {t(value === "assets" ? "invTabAssets" : "invTabStock")}
            <span className="tabular-nums opacity-75">
              {value === "assets" ? assets.length : list.summary.items}
            </span>
          </Link>
        ))}
      </nav>

      {tab === "stock" && <InventorySummaryCards summary={list.summary} />}

      {tab === "stock" && (
        <section
          aria-label={t("inventory")}
          aria-busy={pending}
          className="panel min-w-0 overflow-hidden"
        >
          <InventoryFilters
            key={`${filters.q}|${filters.category}|${filters.property}|${filters.low}|${filters.archived}`}
            initial={filters}
            categories={list.categories}
            properties={list.properties}
            onApply={(next) => navigate({ ...next, page: 1 })}
            onReset={resetFilters}
          />

          <div
            className={`border-t border-base-300 ${pending ? "opacity-60" : ""}`}
          >
            {list.rows.length > 0 ? (
              <InventoryTable
                rows={list.rows}
                showProperty={list.properties.length > 1}
                onUse={(item) => {
                  setNotice("");
                  setDialog({ kind: "use", item });
                }}
                onBuy={(item) => {
                  setNotice("");
                  setDialog({ kind: "buy", item });
                }}
                onEdit={(item) => {
                  setNotice("");
                  setDialog({ kind: "edit", item });
                }}
                onAdjust={(item) => {
                  setNotice("");
                  setDialog({ kind: "adjust", item });
                }}
                onArchive={(item) => {
                  setNotice("");
                  setActionError("");
                  setDialog({ kind: "archive", item });
                }}
                onRestore={(item) => {
                  setNotice("");
                  setActionError("");
                  setDialog({ kind: "restore", item });
                }}
              />
            ) : hasFilters || list.page > 1 ? (
              <EmptyState>
                <span className="block font-semibold text-base-content">
                  {t("invNoMatchTitle")}
                </span>
                <span className="mt-1 block text-sm">
                  {t("invNoMatchHint")}
                </span>
                <Button className="btn-outline mt-3" onClick={resetFilters}>
                  {t("invReset")}
                </Button>
              </EmptyState>
            ) : (
              <EmptyState>
                <span className="block font-semibold text-base-content">
                  {t("invEmptyTitle")}
                </span>
                <span className="mt-1 block text-sm">{t("invEmptyHint")}</span>
                {canAdd && (
                  <Button
                    className="btn-primary mt-3"
                    onClick={() => {
                      setNotice("");
                      setDialog({ kind: "create" });
                    }}
                  >
                    <PlusIcon aria-hidden="true" className="size-4" />
                    {t("invAddItem")}
                  </Button>
                )}
              </EmptyState>
            )}
          </div>

          {list.total > 0 && (
            <LedgerPagination
              page={list.page}
              limit={list.limit}
              total={list.total}
              showingKey="invShowing"
              onChange={({ page }) => navigate({ page })}
            />
          )}
        </section>
      )}

      {tab === "assets" && (
        <AssetsPanel
          assets={assets}
          rooms={assetRooms}
          canManage={canAdd}
          onChanged={(noticeKey) => {
            setNotice(t(noticeKey));
            startTransition(() => router.refresh());
          }}
        />
      )}

      {dialog?.kind === "create" && (
        <ItemFormModal
          suggestions={list.suggestions}
          item={null}
          properties={list.managed}
          categories={list.categories}
          onClose={close}
          onSaved={saved}
        />
      )}
      {dialog?.kind === "createAsset" && (
        <AssetFormModal
          properties={list.managed}
          rooms={assetRooms}
          onClose={close}
          onSaved={(noticeKey) => {
            setDialog(null);
            setActionError("");
            setNotice(t(noticeKey));
            startTransition(() => router.refresh());
          }}
        />
      )}
      {dialog?.kind === "edit" && (
        <ItemFormModal
          suggestions={list.suggestions}
          item={dialog.item}
          properties={list.managed}
          categories={list.categories}
          onClose={close}
          onSaved={saved}
        />
      )}
      {dialog?.kind === "buy" && (
        <BuyStockModal item={dialog.item} onClose={close} onSaved={saved} />
      )}
      {dialog?.kind === "use" && (
        <UseStockModal item={dialog.item} onClose={close} onSaved={saved} />
      )}
      {dialog?.kind === "adjust" && (
        <AdjustStockModal item={dialog.item} onClose={close} onSaved={saved} />
      )}
      {dialog?.kind === "archive" && (
        <Modal title={t("invArchiveTitle")} onClose={close}>
          {actionError && <Alert>{actionError}</Alert>}
          {dialog.item.quantity !== "0" && (
            <Alert tone="info">{t("invArchiveBlocked")}</Alert>
          )}
          <p className="text-sm khmer-safe">
            {t("invArchiveConfirm", { name: dialog.item.name })}
          </p>
          <div className="flex justify-end gap-2">
            <Button className="btn-ghost" onClick={close} disabled={busy}>
              {t("invCancel")}
            </Button>
            <Button
              className="btn-error"
              disabled={busy || dialog.item.quantity !== "0"}
              onClick={() => confirmArchive(dialog.item, true)}
            >
              {t(busy ? "invSaving" : "invArchive")}
            </Button>
          </div>
        </Modal>
      )}
      {dialog?.kind === "restore" && (
        <Modal title={t("invRestoreTitle")} onClose={close}>
          {actionError && <Alert>{actionError}</Alert>}
          <p className="text-sm khmer-safe">
            {t("invRestoreConfirm", { name: dialog.item.name })}
          </p>
          <div className="flex justify-end gap-2">
            <Button className="btn-ghost" onClick={close} disabled={busy}>
              {t("invCancel")}
            </Button>
            <Button
              className="btn-primary"
              disabled={busy}
              onClick={() => confirmArchive(dialog.item, false)}
            >
              {t(busy ? "invSaving" : "invRestore")}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
