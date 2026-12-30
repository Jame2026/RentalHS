"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  notificationChannels,
  notificationStatuses,
  notificationTypes,
  type NotificationLogQuery,
} from "@/shared/schemas/notification-log.schema";
import type {
  NotificationLogDetail,
  NotificationLogList,
} from "@/shared/types/notification-log.types";
import { localName } from "@/shared/utils/localized";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { Input } from "@/frontend/components/ui/Input";
import { Select } from "@/frontend/components/ui/Select";
import { NotificationChannelIcon } from "./NotificationChannelIcon";
import { NotificationDetailsPanel } from "./NotificationDetailsPanel";
import { NotificationStatusBadge } from "./NotificationStatusBadge";
import { formatNotificationTime } from "./notification-format";

export function NotificationLogsPage({
  list,
  query,
}: {
  list: NotificationLogList;
  query: NotificationLogQuery;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const [searchText, setSearchText] = useState(query.q ?? "");
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [retryConfirmOpen, setRetryConfirmOpen] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [banner, setBanner] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  async function confirmRetryFailed() {
    if (retrying || list.failedCount === 0) return;
    setRetrying(true);
    setBanner(null);
    try {
      const response = await fetch("/api/v1/notification-logs/retry-failed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          q: query.q,
          type: query.type,
          channel: query.channel,
          from: query.from,
          to: query.to,
          propertyId: query.propertyId,
        }),
      });
      const body = (await response.json().catch(() => null)) as {
        queued?: number;
        skippedPaid?: number;
        skippedNoContact?: number;
      } | null;
      if (!response.ok || !body) {
        setBanner({ tone: "error", text: t("notifActionFailed") });
      } else {
        const queuedText = t("notifRetryQueued", { count: body.queued ?? 0 });
        const skipped =
          (body.skippedPaid ?? 0) > 0 || (body.skippedNoContact ?? 0) > 0
            ? ` ${t("notifRetrySkipped", {
                paid: body.skippedPaid ?? 0,
                missing: body.skippedNoContact ?? 0,
              })}`
            : "";
        setBanner({ tone: "success", text: `${queuedText}${skipped}` });
        startTransition(() => router.refresh());
      }
    } catch {
      setBanner({ tone: "error", text: t("notifActionFailed") });
    } finally {
      setRetrying(false);
      setRetryConfirmOpen(false);
    }
  }

  useEffect(() => {
    setSearchText(query.q ?? "");
  }, [query.q]);

  const hasFilters = Boolean(
    query.q || query.type || query.channel || query.status || query.from || query.to,
  );

  function updateParams(patch: Record<string, string | undefined>, resetPage = true) {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (value && value.trim()) next.set(key, value.trim());
      else next.delete(key);
    }
    if (resetPage) next.delete("page");
    const qs = next.toString();
    startTransition(() => {
      router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    });
  }

  function clearFilters() {
    setSearchText("");
    const next = new URLSearchParams();
    if (query.propertyId) next.set("propertyId", query.propertyId);
    const qs = next.toString();
    startTransition(() => {
      router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    });
  }

  function selectRow(id: string) {
    updateParams({ selected: id }, false);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileSheetOpen(true);
    }
  }

  const selected: NotificationLogDetail | null = list.selected;

  const statCards = [
    {
      label: t("notifStatTotal"),
      value: list.stats.total,
      color: "text-base-content",
    },
    {
      label: t("notifStatSent"),
      value: list.stats.sent,
      color: "text-emerald-600 dark:text-emerald-400",
    },
    {
      label: t("notifStatFailed"),
      value: list.stats.failed,
      color: "text-rose-600 dark:text-rose-400",
    },
    {
      label: t("notifStatWaiting"),
      value: list.stats.waiting,
      color: "text-amber-600 dark:text-amber-400",
    },
  ];

  const retryLabel = t("notifRetryFailed", { count: list.failedCount });
  const headClass =
    "bg-table-head px-4 py-3 text-left text-xs font-semibold text-secondary-text khmer-safe";
  const cellClass = "border-t border-base-300 px-4 py-3 align-top";

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader title={t("notifTitle")} subtitle={t("notifSubtitle")} />
        {list.permissions.canSend && (
          <button
            type="button"
            disabled={list.failedCount === 0 || retrying}
            onClick={() => setRetryConfirmOpen(true)}
            className="btn btn-primary shrink-0 khmer-safe"
          >
            {retrying ? "…" : retryLabel}
          </button>
        )}
      </div>

      {banner && (
        <div
          role={banner.tone === "error" ? "alert" : "status"}
          className={`rounded-lg border px-4 py-2.5 text-sm khmer-safe ${
            banner.tone === "error"
              ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
              : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300"
          }`}
        >
          {banner.text}
        </div>
      )}

      <section
        className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
        aria-label={t("notifStatTotal")}
      >
        {statCards.map((card) => (
          <div key={card.label} className="panel px-5 py-4">
            <p className="text-xs font-medium text-secondary-text khmer-safe">
              {card.label}
            </p>
            <p
              className={`mt-1.5 text-2xl font-bold tabular-nums ${card.color}`}
            >
              {card.value}
            </p>
          </div>
        ))}
      </section>

      <div
        className={`grid items-start gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(300px,3fr)] ${
          isPending ? "opacity-75 transition-opacity" : ""
        }`}
      >
        <div className="grid min-w-0 gap-4">
          <form
            role="search"
            className="panel flex flex-wrap items-center gap-2.5 p-3.5"
            onSubmit={(e) => {
              e.preventDefault();
              updateParams({ q: searchText });
            }}
          >
            <Input
              type="search"
              name="q"
              maxLength={80}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={t("notifSearchPlaceholder")}
              aria-label={t("notifSearchPlaceholder")}
              className="min-w-[180px] flex-1"
            />
            <Select
              name="type"
              value={query.type ?? ""}
              onChange={(e) => updateParams({ type: e.target.value || undefined })}
              aria-label={t("notifAllTypes")}
              className="w-full sm:w-auto sm:min-w-[155px]"
            >
              <option value="">{t("notifAllTypes")}</option>
              {notificationTypes.map((type) => (
                <option key={type} value={type}>
                  {t(`notifType_${type}`)}
                </option>
              ))}
            </Select>
            <Select
              name="channel"
              value={query.channel ?? ""}
              onChange={(e) =>
                updateParams({ channel: e.target.value || undefined })
              }
              aria-label={t("notifAllChannels")}
              className="w-full sm:w-auto sm:min-w-[140px]"
            >
              <option value="">{t("notifAllChannels")}</option>
              {notificationChannels.map((ch) => (
                <option key={ch} value={ch}>
                  {t(`notifChannel_${ch}`)}
                </option>
              ))}
            </Select>
            <Select
              name="status"
              value={query.status ?? ""}
              onChange={(e) =>
                updateParams({ status: e.target.value || undefined })
              }
              aria-label={t("notifAllStatuses")}
              className="w-full sm:w-auto sm:min-w-[140px]"
            >
              <option value="">{t("notifAllStatuses")}</option>
              {notificationStatuses.map((status) => (
                <option key={status} value={status}>
                  {t(`notifStatus_${status}`)}
                </option>
              ))}
            </Select>
            <Input
              type="date"
              name="from"
              value={query.from ?? ""}
              onChange={(e) =>
                updateParams({ from: e.target.value || undefined })
              }
              aria-label={t("notifDateFrom")}
              title={t("notifDateFrom")}
              className="w-full sm:w-[145px]"
            />
            <Input
              type="date"
              name="to"
              value={query.to ?? ""}
              onChange={(e) => updateParams({ to: e.target.value || undefined })}
              aria-label={t("notifDateTo")}
              title={t("notifDateTo")}
              className="w-full sm:w-[145px]"
            />
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="btn btn-ghost btn-sm text-secondary-text khmer-safe"
              >
                {t("notifClearFilters")}
              </button>
            )}
          </form>

          <section
            className="panel min-w-0 overflow-hidden"
            aria-label={t("notifTitle")}
          >
            {list.rows.length === 0 ? (
              <div className="flex flex-col items-center gap-2 p-8 text-center">
                <EmptyState>
                  {hasFilters ? t("notifNoResults") : t("notifEmpty")}
                </EmptyState>
                {!hasFilters && (
                  <p className="text-sm text-secondary-text khmer-safe">
                    {t("notifEmptyHint")}
                  </p>
                )}
                {hasFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="btn btn-sm btn-outline mt-1 khmer-safe"
                  >
                    {t("notifClearFilters")}
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead>
                      <tr>
                        <th scope="col" className={headClass}>
                          {t("notifColTime")}
                        </th>
                        <th scope="col" className={headClass}>
                          {t("notifColTenant")}
                        </th>
                        <th scope="col" className={headClass}>
                          {t("notifColNotification")}
                        </th>
                        <th scope="col" className={headClass}>
                          {t("notifColChannel")}
                        </th>
                        <th scope="col" className={headClass}>
                          {t("notifColStatus")}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.rows.map((row) => {
                        const isSelected = selected?.id === row.id;
                        const time = formatNotificationTime(
                          row.createdAt,
                          locale,
                          t,
                        );
                        const tenantDisplay = localName(
                          row.tenantName,
                          row.tenantNameKm,
                          locale,
                        );
                        return (
                          <tr
                            key={row.id}
                            className={`transition-colors hover:bg-base-200/70 ${
                              isSelected ? "bg-base-200/90" : ""
                            }`}
                          >
                            <td className={`${cellClass} whitespace-nowrap`}>
                              <span className="block font-medium text-base-content khmer-safe">
                                {time.dateLabel}
                              </span>
                              <span className="block text-xs tabular-nums text-secondary-text">
                                {time.clockLabel}
                              </span>
                            </td>
                            <td className={cellClass}>
                              <span className="block font-medium text-base-content khmer-safe">
                                {tenantDisplay}
                              </span>
                              {row.roomUnit && (
                                <span className="block text-xs text-secondary-text khmer-safe">
                                  {row.roomUnit}
                                </span>
                              )}
                            </td>
                            <td className={cellClass}>
                              <button
                                type="button"
                                onClick={() => selectRow(row.id)}
                                className="text-left font-medium text-primary hover:underline khmer-safe"
                              >
                                {t(`notifType_${row.type}`)}
                              </button>
                            </td>
                            <td className={`${cellClass} whitespace-nowrap`}>
                              <span className="inline-flex items-center gap-1.5 text-base-content khmer-safe">
                                <NotificationChannelIcon channel={row.channel} />
                                {t(`notifChannel_${row.channel}`)}
                              </span>
                            </td>
                            <td className={`${cellClass} whitespace-nowrap`}>
                              <NotificationStatusBadge status={row.status} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile cards */}
                <ul className="divide-y divide-base-300 md:hidden">
                  {list.rows.map((row) => {
                    const isSelected = selected?.id === row.id;
                    const time = formatNotificationTime(row.createdAt, locale, t);
                    const tenantDisplay = localName(
                      row.tenantName,
                      row.tenantNameKm,
                      locale,
                    );
                    return (
                      <li key={row.id}>
                        <button
                          type="button"
                          onClick={() => selectRow(row.id)}
                          className={`flex w-full flex-col gap-2 px-4 py-3.5 text-left transition-colors hover:bg-base-200/70 ${
                            isSelected ? "bg-base-200/90" : ""
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-medium text-primary khmer-safe">
                              {t(`notifType_${row.type}`)}
                            </span>
                            <NotificationStatusBadge status={row.status} />
                          </div>
                          <div className="flex items-center justify-between gap-2 text-sm">
                            <span className="font-medium text-base-content khmer-safe">
                              {tenantDisplay}
                              {row.roomUnit ? ` · ${row.roomUnit}` : ""}
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs text-secondary-text khmer-safe">
                              <NotificationChannelIcon channel={row.channel} />
                              {t(`notifChannel_${row.channel}`)}
                            </span>
                          </div>
                          <span className="text-xs tabular-nums text-secondary-text khmer-safe">
                            {time.dateLabel}, {time.clockLabel}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>

                {list.totalPages > 1 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-base-300 px-4 py-3 text-xs text-secondary-text">
                    <span className="khmer-safe tabular-nums">
                      {t("notifPageInfo", {
                        page: list.page,
                        totalPages: list.totalPages,
                        total: list.total,
                      })}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={list.page <= 1}
                        onClick={() =>
                          updateParams({ page: String(list.page - 1) }, false)
                        }
                        className="btn btn-xs btn-outline khmer-safe"
                      >
                        {t("notifPrevPage")}
                      </button>
                      <button
                        type="button"
                        disabled={list.page >= list.totalPages}
                        onClick={() =>
                          updateParams({ page: String(list.page + 1) }, false)
                        }
                        className="btn btn-xs btn-outline khmer-safe"
                      >
                        {t("notifNextPage")}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        </div>

        {/* Desktop sticky details panel (~30%) */}
        <div className="hidden lg:sticky lg:top-4 lg:block">
          <NotificationDetailsPanel
            detail={selected}
            channels={list.channels}
            canSend={list.permissions.canSend}
            onActionDone={(msg) => {
              setBanner(msg);
              startTransition(() => router.refresh());
            }}
          />
        </div>
      </div>

      {/* Mobile/tablet full-screen sheet */}
      {mobileSheetOpen && selected && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 overflow-y-auto bg-base-100 lg:hidden"
        >
          <NotificationDetailsPanel
            detail={selected}
            channels={list.channels}
            canSend={list.permissions.canSend}
            onClose={() => setMobileSheetOpen(false)}
            onActionDone={(msg) => {
              setBanner(msg);
              startTransition(() => router.refresh());
            }}
          />
        </div>
      )}

      {/* Retry failed confirmation modal */}
      {retryConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
        >
          <div className="panel w-full max-w-sm p-5">
            <h3 className="text-base font-semibold khmer-safe">
              {t("notifConfirmRetryTitle")}
            </h3>
            <p className="mt-2 text-sm text-secondary-text khmer-safe">
              {t("notifConfirmRetryBody", { count: list.failedCount })}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRetryConfirmOpen(false)}
                disabled={retrying}
                className="btn btn-ghost btn-sm khmer-safe"
              >
                {t("notifCancel")}
              </button>
              <button
                type="button"
                onClick={() => void confirmRetryFailed()}
                disabled={retrying}
                className="btn btn-primary btn-sm khmer-safe"
              >
                {t("notifConfirm")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
