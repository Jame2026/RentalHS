"use client";
import { useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { ExpenseList } from "@/shared/types/inventory.types";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Alert } from "@/frontend/components/ui/Alert";
import { Badge } from "@/frontend/components/ui/Badge";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { formatMinor } from "@/frontend/features/billing/utils/billing-format";
import { LedgerPagination } from "@/frontend/features/tenant-ledger/components/LedgerPagination";
import { ArchiveBoxIcon } from "@/frontend/lib/icons";

export function ExpensesPage({ list }: { list: ExpenseList }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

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

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageHeader
        title={t("expenses")}
        subtitle={t("expSubtitle")}
        actions={
          <Link href={`/${locale}/inventory`} className="btn btn-outline">
            <ArchiveBoxIcon aria-hidden="true" className="size-4" />
            {t("expInventoryLink")}
          </Link>
        }
      />

      {list.demo && <Alert tone="info">{t("invDemo")}</Alert>}

      <section
        aria-label={t("expenses")}
        aria-busy={pending}
        className="panel min-w-0 overflow-hidden"
      >
        <div className={pending ? "opacity-60" : ""}>
          {list.rows.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="table w-full">
                <thead>
                  <tr className="text-xs uppercase tracking-wide text-secondary-text">
                    <th>{t("expColDate")}</th>
                    <th>{t("expColProperty")}</th>
                    <th>{t("expColCategory")}</th>
                    <th>{t("expColDescription")}</th>
                    <th>{t("expColSupplier")}</th>
                    <th>{t("expColMethod")}</th>
                    <th className="text-right">{t("expColAmount")}</th>
                    <th>{t("expColReceipt")}</th>
                    <th>{t("expColStatus")}</th>
                  </tr>
                </thead>
                <tbody>
                  {list.rows.map((row) => (
                    <tr key={row.id} className="border-base-200">
                      <td className="whitespace-nowrap tabular-nums">
                        {row.date}
                      </td>
                      <td className="khmer-safe">{row.property}</td>
                      <td className="text-secondary-text khmer-safe">
                        {row.category}
                      </td>
                      <td>
                        <div className="font-medium khmer-safe">
                          {row.description}
                        </div>
                        {row.stock && (
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-secondary-text">
                            <Link
                              href={`/${locale}/inventory/${row.stock.itemId}?movement=${row.stock.movementId}`}
                              className="link link-primary"
                            >
                              {t("expStockManaged")}
                            </Link>
                            <span>{t("expStockLockedHint")}</span>
                          </div>
                        )}
                      </td>
                      <td className="text-secondary-text khmer-safe">
                        {row.supplier || "—"}
                      </td>
                      <td className="text-sm">
                        {row.method ? t("invMethod_" + row.method) : "—"}
                      </td>
                      <td className="text-right font-semibold tabular-nums whitespace-nowrap">
                        {formatMinor(row.amountMinor, row.currency)}
                      </td>
                      <td className="whitespace-nowrap text-sm">
                        {row.hasReceipt ? (
                          <a
                            href={`/api/v1/expenses/${row.id}/receipt`}
                            target="_blank"
                            rel="noreferrer"
                            className="link link-primary"
                          >
                            {t("expViewReceipt")}
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        {row.voided ? (
                          <div>
                            <Badge tone="error">{t("expVoided")}</Badge>
                            {row.voidReason && (
                              <p className="mt-0.5 text-xs text-secondary-text khmer-safe">
                                {row.voidReason}
                              </p>
                            )}
                          </div>
                        ) : (
                          <Badge tone="success">{t("expActive")}</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState>
              <span className="block font-semibold text-base-content">
                {t("expEmptyTitle")}
              </span>
              <span className="mt-1 block text-sm">{t("expEmptyHint")}</span>
            </EmptyState>
          )}
        </div>

        {list.total > 0 && (
          <LedgerPagination
            page={list.page}
            limit={list.limit}
            total={list.total}
            showingKey="expShowing"
            onChange={({ page }) => goToPage(page ?? 1)}
          />
        )}
      </section>
    </div>
  );
}
