"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  contractStates,
  type ContractList,
} from "@/shared/types/contract.types";
import {
  formatLedgerDate,
  formatLedgerMoney,
} from "@/shared/utils/ledger-text";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { Input } from "@/frontend/components/ui/Input";
import { Select } from "@/frontend/components/ui/Select";
import { LedgerPagination } from "@/frontend/features/tenant-ledger/components/LedgerPagination";
import { MagnifyingGlassIcon } from "@/frontend/lib/icons";
import { AgreementTermsModal } from "./components/AgreementTermsModal";
import { ContractStateBadge } from "./components/ContractStateBadge";

const columns = [
  "conColReference",
  "conTenant",
  "conRoom",
  "conColPeriod",
  "conColRent",
  "depColStatus",
];

export function ContractsPage({
  list,
  q,
  state,
  termFields,
}: {
  list: ContractList;
  q: string;
  state: string;
  termFields: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState("");

  // Filters and paging live in the URL, so a link reopens the same view.
  function navigate(change: {
    q?: string;
    state?: string;
    page?: number;
    limit?: number;
  }) {
    const next = { q, state, page: 1, limit: list.limit, ...change };
    const query = new URLSearchParams();
    if (next.q) query.set("q", next.q);
    if (next.state) query.set("state", next.state);
    if (next.page > 1) query.set("page", String(next.page));
    if (next.limit !== 10) query.set("limit", String(next.limit));
    const search = query.toString();
    startTransition(() =>
      router.push(search ? `${pathname}?${search}` : pathname, {
        scroll: false,
      }),
    );
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageHeader
        title={t("contracts")}
        subtitle={t("conSubtitle")}
        actions={
          list.canEditTerms && (
            <Button
              className="border-base-300 bg-base-100"
              onClick={() => {
                setNotice("");
                setEditing(true);
              }}
            >
              {t("conTermsEdit")}
            </Button>
          )
        }
      />
      {list.sample && <Alert tone="info">{t("conSample")}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}
      <section
        aria-label={t("contracts")}
        aria-busy={pending}
        className="panel min-w-0 overflow-hidden"
      >
        {/* The key resets the fields when the URL changes, as with Back. */}
        <form
          key={`${q}|${state}`}
          role="search"
          className="flex flex-wrap gap-3 p-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            navigate({
              q: String(form.get("q")).trim(),
              state: String(form.get("state")),
            });
          }}
        >
          <div className="w-full sm:w-64">
            <Input
              type="search"
              name="q"
              aria-label={t("conSearch")}
              placeholder={t("conSearch")}
              maxLength={80}
              defaultValue={q}
            />
          </div>
          <Select
            name="state"
            className="w-full sm:w-48"
            aria-label={t("depColStatus")}
            defaultValue={state}
          >
            <option value="">{t("conAllStates")}</option>
            {contractStates.map((value) => (
              <option key={value} value={value}>
                {t("conState_" + value)}
              </option>
            ))}
          </Select>
          <Button type="submit" className="btn-primary">
            <MagnifyingGlassIcon aria-hidden="true" className="size-4" />
            {t("depFilter")}
          </Button>
          {(q || state) && (
            <Button
              className="border-base-300 bg-base-100"
              onClick={() => navigate({ q: "", state: "" })}
            >
              {t("depReset")}
            </Button>
          )}
        </form>
        <div
          className={`border-t border-base-300 ${pending ? "opacity-60" : ""}`}
        >
          {list.rows.length ? (
            <div className="overflow-x-auto">
              <table className="table min-w-[820px] text-sm">
                <caption className="sr-only">{t("contracts")}</caption>
                <thead className="bg-base-200 text-xs text-secondary-text">
                  <tr>
                    {columns.map((key) => (
                      <th
                        key={key}
                        scope="col"
                        className={`caps whitespace-nowrap font-semibold khmer-safe ${key === "conColRent" ? "text-right" : ""}`}
                      >
                        {t(key)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {list.rows.map((row) => (
                    <tr key={row.id} className="hover:bg-base-200">
                      <td className="whitespace-nowrap font-medium">
                        <Link
                          className="link link-primary text-primary-text no-underline hover:underline"
                          href={`/${locale}/contracts/${encodeURIComponent(row.id)}`}
                        >
                          {row.reference}
                        </Link>
                      </td>
                      <td className="khmer-safe">{row.tenant}</td>
                      <td className="khmer-safe">
                        {row.property} — {row.room}
                      </td>
                      <td className="whitespace-nowrap tabular-nums khmer-safe">
                        {formatLedgerDate(row.startDate)} –{" "}
                        {row.endDate
                          ? formatLedgerDate(row.endDate)
                          : t("conOpenEnded")}
                      </td>
                      <td className="whitespace-nowrap text-right tabular-nums">
                        {formatLedgerMoney(row.rentMinor, row.currency)}
                      </td>
                      <td>
                        <ContractStateBadge state={row.state} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState>
              {t(q || state || list.page > 1 ? "conNoMatch" : "conEmpty")}
            </EmptyState>
          )}
        </div>
        {list.total > 0 && (
          <LedgerPagination
            page={list.page}
            limit={list.limit}
            total={list.total}
            showingKey="conShowing"
            onChange={navigate}
          />
        )}
      </section>
      {editing && (
        <AgreementTermsModal
          fields={termFields}
          onClose={() => setEditing(false)}
          onSaved={(result) => {
            setEditing(false);
            setNotice(t(result.sample ? "conDemoSaved" : "conSaved"));
          }}
        />
      )}
    </div>
  );
}
