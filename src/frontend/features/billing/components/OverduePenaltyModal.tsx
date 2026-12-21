"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Alert } from "@/frontend/components/ui/Alert";
import { Modal } from "@/frontend/components/ui/Modal";
import { formatDayMonthYear } from "@/shared/utils/date";
import { useOverdueCheck } from "../hooks/useOverdueCheck";
import type { OverduePreview } from "../types/billing.types";
import {
  addMoney,
  formatByCurrency,
  formatMinor,
  toMoney,
} from "../utils/billing-format";

function RuleText({ rule, property }: OverduePreview["rules"][number]) {
  const t = useTranslations();
  const amount = formatMinor(String(rule.amount), rule.currency);
  const text =
    rule.method === "percent"
      ? t("billingRulePercent", {
          rate: (rule.amount / 100).toFixed(2),
          days: rule.graceDays,
        })
      : t(rule.method === "fixed" ? "billingRuleFixed" : "billingRuleDaily", {
          amount,
          days: rule.graceDays,
        });
  const cap = rule.maxMinor
    ? " · " +
      t("billingRuleCap", {
        amount: formatMinor(String(rule.maxMinor), rule.currency),
      })
    : "";
  return (
    <>
      {property
        ? `${property}: ${text}`
        : t("billingOverdueRule", { rule: text + cap })}
    </>
  );
}

export function OverduePenaltyModal({
  propertyId,
  onClose,
}: {
  propertyId: string;
  onClose: () => void;
}) {
  const t = useTranslations();
  const { preview, apply } = useOverdueCheck(propertyId, true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const data = preview.data;
  const chargeable = (data?.rows ?? []).filter(
    (row) => !row.alreadyApplied && !!Number(row.penaltyMinor),
  );
  const chosen = chargeable.filter((row) => selected.has(row.invoiceId));
  const total = chosen.reduce(
    (sum, row) => addMoney(sum, row.currency, row.penaltyMinor ?? "0"),
    {},
  );
  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
    setConfirming(false);
  }
  const done = apply.data;
  return (
    <Modal
      title={t("billingOverdueTitle")}
      onClose={onClose}
      className="max-w-3xl"
    >
      {preview.isPending && <span className="skeleton h-32 w-full" />}
      {preview.isError && (
        <Alert>
          {t("billingErrorServer")}{" "}
          <button
            type="button"
            className="link"
            onClick={() => preview.refetch()}
          >
            {t("billingRetry")}
          </button>
        </Alert>
      )}
      {data && (
        <>
          {data.sample && (
            <p className="text-sm text-secondary-text">
              {t("billingSampleNote")}
            </p>
          )}
          {data.rules.length ? (
            <ul className="grid gap-1 text-sm khmer-safe">
              {data.rules.map((row) => (
                <li key={row.property ?? ""}>
                  <RuleText {...row} />
                </li>
              ))}
            </ul>
          ) : (
            <Alert tone="info">{t("billingOverdueNoRule")}</Alert>
          )}
          {!data.rows.length ? (
            <p className="text-sm text-secondary-text">
              {t("billingOverdueNone")}
            </p>
          ) : (
            <div className="max-h-[50vh] overflow-auto rounded-lg border border-base-300">
              <table className="table table-sm">
                <thead className="sticky top-0 bg-base-200">
                  <tr>
                    <th>
                      <span className="sr-only">{t("billingSelectAll")}</span>
                    </th>
                    <th>{t("billingColInvoice")}</th>
                    <th>{t("billingColTenant")}</th>
                    <th>{t("billingColDue")}</th>
                    <th className="text-right">{t("billingColDaysLate")}</th>
                    <th className="text-right">{t("billingColBalance")}</th>
                    <th className="text-right">{t("billingColPenalty")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => {
                    const can = chargeable.includes(row);
                    return (
                      <tr key={row.invoiceId}>
                        <td>
                          <input
                            type="checkbox"
                            className="checkbox checkbox-sm rounded-[4px] checkbox-warning"
                            aria-label={t("billingSelectContract", {
                              name: row.number,
                            })}
                            disabled={!can || apply.isPending}
                            checked={selected.has(row.invoiceId)}
                            onChange={() => toggle(row.invoiceId)}
                          />
                        </td>
                        <td className="whitespace-nowrap">{row.number}</td>
                        <td className="khmer-safe">
                          {row.tenant} · {row.room}
                        </td>
                        <td className="whitespace-nowrap">
                          {formatDayMonthYear(row.dueDate)}
                        </td>
                        <td className="text-right tabular-nums">
                          {row.daysLate}
                        </td>
                        <td className="text-right tabular-nums">
                          {formatMinor(row.balanceMinor, row.currency)}
                        </td>
                        <td className="text-right tabular-nums">
                          {row.alreadyApplied
                            ? t("billingOverdueApplied")
                            : row.penaltyMinor !== null
                              ? formatMinor(row.penaltyMinor, row.currency)
                              : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {confirming && chosen.length > 0 && !done && (
            <div
              role="alert"
              className="alert alert-soft alert-warning text-sm khmer-safe"
            >
              {t("billingOverdueConfirm", {
                count: chosen.length,
                amount: formatByCurrency(toMoney(total)).join(" + "),
              })}
            </div>
          )}
          {done && (
            <Alert tone="success">
              {t("billingOverdueDone", {
                applied: done.applied,
                skipped: done.skipped,
              })}
              {done.sample && " " + t("billingResultSample")}
            </Alert>
          )}
          {apply.isError && <Alert>{t("billingErrorServer")}</Alert>}
        </>
      )}
      <div className="modal-action flex-wrap">
        <button type="button" className="btn" onClick={onClose}>
          {t("billingClose")}
        </button>
        {!!data?.rules.length &&
          !done &&
          (confirming ? (
            <button
              type="button"
              className="btn btn-warning text-slate-900"
              disabled={!chosen.length || apply.isPending}
              onClick={() => apply.mutate(chosen.map((row) => row.invoiceId))}
            >
              {apply.isPending && (
                <span className="loading loading-spinner loading-xs" />
              )}
              {t("billingOverdueConfirmApply")}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-warning text-slate-900"
              disabled={!chosen.length}
              onClick={() => setConfirming(true)}
            >
              {t("billingOverdueApply", { count: chosen.length })}
            </button>
          ))}
      </div>
    </Modal>
  );
}
