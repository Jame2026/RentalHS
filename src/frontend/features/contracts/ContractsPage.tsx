"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  agreementStatuses,
  type AgreementStatus,
} from "@/shared/types/agreement.types";
import {
  contractStates,
  type ContractAgreementSummary,
  type ContractList,
} from "@/shared/types/contract.types";
import {
  formatLedgerDate,
  formatLedgerMoney,
} from "@/shared/utils/ledger-text";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Alert } from "@/frontend/components/ui/Alert";
import { Badge, type BadgeTone } from "@/frontend/components/ui/Badge";
import { Button } from "@/frontend/components/ui/Button";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { Select } from "@/frontend/components/ui/Select";
import { LedgerPagination } from "@/frontend/features/tenant-ledger/components/LedgerPagination";
import { MagnifyingGlassIcon } from "@/frontend/lib/icons";
import { ContractStateBadge } from "./components/ContractStateBadge";

const columns = [
  "conColReference",
  "conTenant",
  "conRoom",
  "conColPeriod",
  "conColRent",
  "conColAgreement",
  "depColStatus",
];

const agreementTones: Record<AgreementStatus | "not_created", BadgeTone> = {
  details_missing: "warning",
  ready_to_print: "info",
  waiting_for_thumbprints: "info",
  signed: "success",
  not_created: "neutral",
};

const agreementActions: Record<AgreementStatus | "not_created", string> = {
  details_missing: "conAgreementAction_fill_in",
  ready_to_print: "conAgreementAction_print",
  waiting_for_thumbprints: "conAgreementAction_upload",
  signed: "conAgreementAction_view",
  not_created: "conAgreementAction_create",
};

function AgreementCell({
  contractId,
  agreement,
  locale,
}: {
  contractId: string;
  agreement: ContractAgreementSummary | null;
  locale: string;
}) {
  const t = useTranslations();
  const key = agreement?.status ?? "not_created";
  const label =
    key === "details_missing"
      ? t("conAgreementState_details_missing", {
          count: agreement?.missingCount ?? 0,
        })
      : t("conAgreementState_" + key);
  return (
    <div className="flex flex-col items-start gap-1">
      <Badge
        tone={agreementTones[key]}
        className="h-auto min-h-5 whitespace-nowrap"
      >
        {label}
      </Badge>
      <Link
        className="link link-primary text-xs font-medium text-primary-text underline"
        href={`/${locale}/contracts/${encodeURIComponent(contractId)}?tab=agreement`}
      >
        {t(agreementActions[key])}
      </Link>
    </div>
  );
}

export function ContractsPage({
  list,
  q,
  state,
  agreement,
}: {
  list: ContractList;
  q: string;
  state: string;
  agreement: string;
  termFields: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [pickingTenant, setPickingTenant] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");

  // Filters and paging live in the URL, so a link reopens the same view.
  function navigate(change: {
    q?: string;
    state?: string;
    agreement?: string;
    page?: number;
    limit?: number;
  }) {
    const next = { q, state, agreement, page: 1, limit: list.limit, ...change };
    const query = new URLSearchParams();
    if (next.q) query.set("q", next.q);
    if (next.state) query.set("state", next.state);
    if (next.agreement) query.set("agreement", next.agreement);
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
          <div className="flex flex-wrap gap-2">
            {list.canEditTerms && (
              <Link
                className="btn border-base-300 bg-base-100"
                href={`/${locale}/contracts/terms`}
              >
                {t("conTermsEdit")}
              </Link>
            )}
            <Button
              className="btn-primary"
              onClick={() => {
                setPickerQuery("");
                setPickingTenant(true);
              }}
            >
              {t("conNewAgreement")}
            </Button>
          </div>
        }
      />
      {list.sample && <Alert tone="info">{t("conSample")}</Alert>}
      <section
        aria-label={t("contracts")}
        aria-busy={pending}
        className="panel min-w-0 overflow-hidden"
      >
        {/* The key resets the fields when the URL changes, as with Back. */}
        <form
          key={`${q}|${state}|${agreement}`}
          role="search"
          className="flex flex-wrap gap-3 p-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            navigate({
              q: String(form.get("q")).trim(),
              state: String(form.get("state")),
              agreement: String(form.get("agreement")),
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
          <Select
            name="agreement"
            className="w-full sm:w-52"
            aria-label={t("conColAgreement")}
            defaultValue={agreement}
          >
            <option value="">{t("conAllAgreements")}</option>
            {agreementStatuses.map((value) => (
              <option key={value} value={value}>
                {t("conAgreementFilter_" + value)}
              </option>
            ))}
          </Select>
          <Button type="submit" className="btn-primary">
            <MagnifyingGlassIcon aria-hidden="true" className="size-4" />
            {t("depFilter")}
          </Button>
          {(q || state || agreement) && (
            <Button
              className="border-base-300 bg-base-100"
              onClick={() => navigate({ q: "", state: "", agreement: "" })}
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
              <table className="table min-w-[960px] text-sm">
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
                        <AgreementCell
                          contractId={row.id}
                          agreement={row.agreement}
                          locale={locale}
                        />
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
              {t(
                q || state || agreement || list.page > 1
                  ? "conNoMatch"
                  : "conEmpty",
              )}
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
      {pickingTenant && (
        <Modal
          title={t("conPickTenantTitle")}
          onClose={() => setPickingTenant(false)}
        >
          <p className="text-sm text-secondary-text khmer-safe">
            {t("conPickTenantSubtitle")}
          </p>
          <Input
            type="search"
            value={pickerQuery}
            onChange={(e) => setPickerQuery(e.target.value)}
            placeholder={t("conSearch")}
            aria-label={t("conSearch")}
          />
          <ul className="max-h-72 divide-y divide-base-300 overflow-y-auto rounded-lg border border-base-300">
            {list.rows
              .filter((row) => {
                const needle = pickerQuery.trim().toLowerCase();
                if (!needle) return true;
                return (
                  row.tenant.toLowerCase().includes(needle) ||
                  row.room.toLowerCase().includes(needle) ||
                  row.reference.toLowerCase().includes(needle)
                );
              })
              .map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setPickingTenant(false);
                      startTransition(() =>
                        router.push(
                          `/${locale}/contracts/${encodeURIComponent(row.id)}?tab=agreement`,
                        ),
                      );
                    }}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-base-200"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium khmer-safe">
                        {row.tenant}
                      </p>
                      <p className="truncate text-xs text-secondary-text khmer-safe">
                        {row.reference} · {row.property} — {row.room}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-medium text-primary-text">
                      {t(
                        agreementActions[row.agreement?.status ?? "not_created"],
                      )}
                    </span>
                  </button>
                </li>
              ))}
            {list.rows.filter((row) => {
              const needle = pickerQuery.trim().toLowerCase();
              if (!needle) return true;
              return (
                row.tenant.toLowerCase().includes(needle) ||
                row.room.toLowerCase().includes(needle) ||
                row.reference.toLowerCase().includes(needle)
              );
            }).length === 0 && (
              <li className="px-4 py-6 text-center text-sm text-secondary-text khmer-safe">
                {t("conNoMatch")}
              </li>
            )}
          </ul>
          <div className="flex justify-end">
            <Button
              className="border-base-300 bg-base-100"
              onClick={() => setPickingTenant(false)}
            >
              {t("agtCancel")}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
