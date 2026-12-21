"use client";
import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import type {
  DepositActionResult,
  DepositList,
  DepositTransactionRow,
} from "@/shared/types/deposit.types";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { LedgerPagination } from "@/frontend/features/tenant-ledger/components/LedgerPagination";
import { PlusIcon } from "@/frontend/lib/icons";
import { DepositDetailModal } from "./components/DepositDetailModal";
import { DepositFilters } from "./components/DepositFilters";
import { DepositReasonModal } from "./components/DepositReasonModal";
import { DepositsTable } from "./components/DepositsTable";
import { DepositSummaryCards } from "./components/DepositSummaryCards";
import { RecordDepositModal } from "./components/RecordDepositModal";
import { SettleDepositModal } from "./components/SettleDepositModal";
import type { SettlementType } from "./components/settlements";

type Dialog =
  | { kind: "record" }
  | { kind: "view"; id: string }
  | { kind: "settle"; id: string; type: SettlementType }
  // Voids the deposit, or reverses one transaction of it.
  | { kind: "reason"; id: string; transaction?: DepositTransactionRow };

export function DepositsPage({
  list,
  q,
  status,
}: {
  list: DepositList;
  q: string;
  status: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const pathname = usePathname();
  const client = useQueryClient();
  const [pending, startTransition] = useTransition();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState("");

  // Filters and paging live in the URL, so a link reopens the same view.
  function navigate(change: {
    q?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) {
    const next = { q, status, page: 1, limit: list.limit, ...change };
    const query = new URLSearchParams();
    if (next.q) query.set("q", next.q);
    if (next.status) query.set("status", next.status);
    if (next.page > 1) query.set("page", String(next.page));
    if (next.limit !== 10) query.set("limit", String(next.limit));
    const search = query.toString();
    startTransition(() =>
      router.push(search ? `${pathname}?${search}` : pathname, {
        scroll: false,
      }),
    );
  }

  function saved(result: DepositActionResult) {
    setDialog(null);
    setNotice(t(result.sample ? "depDemoSaved" : "depSaved"));
    void client.invalidateQueries({ queryKey: ["deposits"] });
    startTransition(() => router.refresh());
  }

  const close = () => setDialog(null);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageHeader
        title={t("securityDeposits")}
        subtitle={t("depSubtitle")}
        actions={
          list.canManage && (
            <Button
              className="btn-primary"
              onClick={() => {
                setNotice("");
                setDialog({ kind: "record" });
              }}
            >
              <PlusIcon aria-hidden="true" className="size-4" />
              {t("depRecord")}
            </Button>
          )
        }
      />
      {list.sample && <Alert tone="info">{t("depSample")}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}
      <DepositSummaryCards summary={list.summary} />
      <section
        aria-label={t("securityDeposits")}
        aria-busy={pending}
        className="panel min-w-0 overflow-hidden"
      >
        {/* The key resets the fields when the URL changes, as with Back. */}
        <DepositFilters
          key={`${q}|${status}`}
          q={q}
          status={status}
          onApply={navigate}
        />
        <div
          className={`border-t border-base-300 ${pending ? "opacity-60" : ""}`}
        >
          {list.rows.length ? (
            <DepositsTable
              rows={list.rows}
              canManage={list.canManage}
              onView={(id) => setDialog({ kind: "view", id })}
              onSettle={(id, type) => {
                setNotice("");
                setDialog({ kind: "settle", id, type });
              }}
            />
          ) : (
            <EmptyState>
              {t(q || status || list.page > 1 ? "depNoMatch" : "depEmpty")}
            </EmptyState>
          )}
        </div>
        {list.total > 0 && (
          <LedgerPagination
            page={list.page}
            limit={list.limit}
            total={list.total}
            showingKey="depShowing"
            onChange={navigate}
          />
        )}
      </section>
      {dialog?.kind === "record" && (
        <RecordDepositModal onClose={close} onSaved={saved} />
      )}
      {dialog?.kind === "view" && (
        <DepositDetailModal
          id={dialog.id}
          onClose={close}
          onSettle={(type) =>
            setDialog({ kind: "settle", id: dialog.id, type })
          }
          onVoid={() => setDialog({ kind: "reason", id: dialog.id })}
          onReverse={(transaction) =>
            setDialog({ kind: "reason", id: dialog.id, transaction })
          }
        />
      )}
      {dialog?.kind === "settle" && (
        <SettleDepositModal
          id={dialog.id}
          type={dialog.type}
          onClose={close}
          onSaved={saved}
        />
      )}
      {dialog?.kind === "reason" && (
        <DepositReasonModal
          id={dialog.id}
          transaction={dialog.transaction}
          onClose={close}
          onSaved={saved}
        />
      )}
    </div>
  );
}
