"use client";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Alert } from "@/frontend/components/ui/Alert";
import { Modal } from "@/frontend/components/ui/Modal";
import { ClockIcon } from "@/frontend/lib/icons";
import { formatDayMonthYear } from "@/shared/utils/date";
import { billingApi } from "../api/billing.api";
import { billingKeys } from "../hooks/useBillableContracts";
import type { AutomationView } from "../types/billing.types";
import { periodLabel } from "../utils/billing-format";

const timeOf = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Phnom_Penh",
  }).format(new Date(iso));

function History({
  propertyId,
  onClose,
}: {
  propertyId: string;
  onClose: () => void;
}) {
  const t = useTranslations();
  const history = useQuery({
    queryKey: billingKeys.history(propertyId),
    queryFn: () => billingApi.history(propertyId),
  });
  return (
    <Modal title={t("billingHistoryTitle")} onClose={onClose}>
      {history.isPending && <span className="skeleton h-20 w-full" />}
      {history.isError && <Alert>{t("billingErrorServer")}</Alert>}
      {history.data && !history.data.length && (
        <p className="text-sm text-secondary-text">
          {t("billingHistoryEmpty")}
        </p>
      )}
      {history.data && history.data.length > 0 && (
        <ul className="divide-y divide-base-300 text-sm">
          {history.data.map((run) => (
            <li
              key={run.id}
              className="flex flex-wrap justify-between gap-2 py-2"
            >
              <span>
                {formatDayMonthYear(run.at)} {timeOf(run.at)} ·{" "}
                {periodLabel(run.period, t)}
              </span>
              <span className="text-secondary-text">
                {t("billingHistoryRun", {
                  generated: run.generated,
                  skipped: run.skipped,
                  failed: run.failed,
                })}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="modal-action">
        <button type="button" className="btn" onClick={onClose}>
          {t("billingClose")}
        </button>
      </div>
    </Modal>
  );
}

function Configure({
  view,
  onClose,
}: {
  view: AutomationView;
  onClose: () => void;
}) {
  const t = useTranslations();
  const client = useQueryClient();
  const [enabled, setEnabled] = useState(view.enabled);
  const [day, setDay] = useState(view.day);
  const [time, setTime] = useState(view.time);
  const save = useMutation({
    mutationFn: () => billingApi.updateAutomation({ enabled, day, time }),
    onSuccess: (data) => {
      client.setQueryData(billingKeys.automation, data);
      onClose();
    },
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }
  return (
    <Modal title={t("billingAutomationConfigure")} onClose={onClose}>
      <form className="grid gap-4" onSubmit={submit}>
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            className="toggle toggle-primary"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
          />
          <span className="khmer-safe">{t("billingAutomationEnable")}</span>
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">{t("billingAutomationDay")}</span>
          <select
            className="select select-bordered h-10 min-h-10"
            value={day}
            onChange={(e) => setDay(Number(e.target.value))}
          >
            {Array.from({ length: 28 }, (_, i) => i + 1).map((value) => (
              <option key={value} value={value}>
                {t("billingAutomationDayValue", { day: value })}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">{t("billingAutomationTime")}</span>
          <input
            type="time"
            required
            className="input input-bordered h-10"
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
        </label>
        <p className="text-xs text-secondary-text khmer-safe">
          {t("billingAutomationScheduler")}
        </p>
        {save.isError && <Alert>{t("billingErrorServer")}</Alert>}
        <div className="modal-action">
          <button type="button" className="btn" onClick={onClose}>
            {t("billingCancel")}
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={save.isPending}
          >
            {save.isPending && (
              <span className="loading loading-spinner loading-xs" />
            )}
            {t("billingAutomationSave")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function BillingAutomationPanel({
  initial,
  propertyId,
  canConfigure,
  sample,
}: {
  initial: AutomationView;
  propertyId: string;
  canConfigure: boolean;
  sample: boolean;
}) {
  const t = useTranslations();
  const [dialog, setDialog] = useState<"configure" | "history" | null>(null);
  const { data = initial } = useQuery({
    queryKey: billingKeys.automation,
    queryFn: billingApi.automation,
    initialData: initial,
    staleTime: 60_000,
  });
  const next = data.nextRun;
  const rows: [string, string][] = [
    [
      t("billingAutomationStatus"),
      data.enabled ? t("billingEnabled") : t("billingDisabled"),
    ],
    [
      t("billingAutomationDay"),
      t("billingAutomationDayValue", { day: data.day }),
    ],
    [t("billingAutomationTime"), data.time],
    [t("billingAutomationTimezone"), data.timeZone],
    [
      t("billingAutomationLast"),
      data.lastRun
        ? formatDayMonthYear(data.lastRun.at) + " " + timeOf(data.lastRun.at)
        : t("billingNever"),
    ],
    [
      t("billingAutomationNext"),
      next
        ? formatDayMonthYear(next) + " " + timeOf(next)
        : t("billingNotScheduled"),
    ],
    [t("billingAutomationResult"), data.lastRun?.result ?? "—"],
  ];
  return (
    <section
      className="panel grid gap-3 p-5"
      aria-labelledby="automation-title"
    >
      <h2
        id="automation-title"
        className="flex items-center gap-2 text-base font-semibold khmer-safe"
      >
        <ClockIcon aria-hidden="true" className="size-5 text-info-text" />
        {t("billingAutomationTitle")}
      </h2>
      <p className="text-sm text-secondary-text khmer-safe">
        {t("billingAutomationDescription")}
      </p>
      <dl className="grid gap-1.5 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt className="text-secondary-text khmer-safe">{label}</dt>
            <dd className="text-right font-medium">
              {label === t("billingAutomationStatus") ? (
                <span
                  className={`badge badge-sm border-0 font-semibold ${data.enabled ? "bg-tint-success text-success-text" : "bg-base-200 text-secondary-text"}`}
                >
                  {value}
                </span>
              ) : (
                value
              )}
            </dd>
          </div>
        ))}
      </dl>
      {!data.enabled && (
        <p className="text-xs text-secondary-text khmer-safe">
          {t("billingAutomationScheduler")}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {canConfigure && !sample ? (
          <button
            type="button"
            className="btn btn-sm rounded-lg border-base-300 bg-base-100"
            onClick={() => setDialog("configure")}
          >
            {t("billingAutomationConfigure")}
          </button>
        ) : (
          !canConfigure &&
          !sample && (
            <p className="w-full text-xs text-secondary-text">
              {t("billingAutomationOwnerOnly")}
            </p>
          )
        )}
        <button
          type="button"
          className="btn btn-sm btn-ghost rounded-lg"
          onClick={() => setDialog("history")}
        >
          {t("billingAutomationHistory")}
        </button>
      </div>
      {dialog === "configure" && (
        <Configure view={data} onClose={() => setDialog(null)} />
      )}
      {dialog === "history" && (
        <History propertyId={propertyId} onClose={() => setDialog(null)} />
      )}
    </section>
  );
}
