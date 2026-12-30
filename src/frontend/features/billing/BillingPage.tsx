"use client";
import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Alert } from "@/frontend/components/ui/Alert";
import { Badge } from "@/frontend/components/ui/Badge";
import { BoltIcon } from "@/frontend/lib/icons";
import type {
  AutomationView,
  BillableContract,
  BillingCapabilities,
  BillingContractsResponse,
  BillingFilter,
  BillingPreview,
  BillingProperty,
  BillingResult,
  BillingSummary,
} from "./types/billing.types";
import { BillingApiError } from "./api/billing.api";
import { useBillableContracts } from "./hooks/useBillableContracts";
import { useBillingSummary } from "./hooks/useBillingSummary";
import { useBillingPreview } from "./hooks/useBillingPreview";
import { useGenerateBilling } from "./hooks/useGenerateBilling";
import { periodLabel as labelOf } from "./utils/billing-format";
import {
  BillableContractsTable,
  isEligible,
} from "./components/BillableContractsTable";
import { BillingAutomationPanel } from "./components/BillingAutomationPanel";
import { BillingConfirmModal } from "./components/BillingConfirmModal";
import { BillingPageHeader } from "./components/BillingPageHeader";
import { BillingPeriodFilter } from "./components/BillingPeriodFilter";
import { BillingPreviewModal } from "./components/BillingPreviewModal";
import { BillingResultModal } from "./components/BillingResultModal";
import { BillingSummaryCards } from "./components/BillingSummaryCards";
import {
  GenerateStatementsPanel,
  generateLabel,
  type DeliveryOptions,
} from "./components/GenerateStatementsPanel";
import { OverduePenaltyModal } from "./components/OverduePenaltyModal";

type Props = {
  initialPeriod: string;
  initialPropertyId: string;
  currentYear: number;
  invalidPeriod: boolean;
  properties: BillingProperty[];
  capabilities: BillingCapabilities;
  contracts: BillingContractsResponse;
  summary: BillingSummary;
  automation: AutomationView;
};

type Dialog =
  | { kind: "confirm"; preview: BillingPreview }
  | { kind: "preview"; preview: BillingPreview; back?: boolean }
  | { kind: "result"; result: BillingResult }
  | { kind: "overdue" }
  | null;

function errorKey(error: unknown) {
  if (!(error instanceof BillingApiError)) return "billingErrorServer";
  if (error.status === 0) return "billingErrorNetwork";
  if (error.status === 403) return "billingErrorDenied";
  if (error.status === 404) return "billingErrorNotFound";
  if (error.status === 400) return "billingInvalidPeriod";
  return "billingErrorServer";
}

export function BillingPage(props: Props) {
  const t = useTranslations();
  const [period, setPeriod] = useState(props.initialPeriod);
  const [propertyId, setPropertyId] = useState(props.initialPropertyId);
  const [filter, setFilter] = useState<BillingFilter>("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [processing, setProcessing] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<Dialog>(null);
  const [options, setOptions] = useState<DeliveryOptions>({
    email: false,
    telegram: false,
    pdf: true,
  });
  const initialKey =
    period === props.initialPeriod && propertyId === props.initialPropertyId;
  const contracts = useBillableContracts(
    period,
    propertyId,
    initialKey ? props.contracts : undefined,
  );
  const summary = useBillingSummary(
    period,
    propertyId,
    initialKey ? props.summary : undefined,
  );
  const preview = useBillingPreview(period, propertyId);
  const generate = useGenerateBilling(period, propertyId);
  const label = labelOf(period, t);
  const rows = useMemo(() => contracts.data?.contracts ?? [], [contracts.data]);
  const counts = {
    all: rows.length,
    unbilled: rows.filter((row) => row.status === "unbilled").length,
    billed: rows.filter((row) => row.status === "billed").length,
  };
  const visible =
    filter === "all" ? rows : rows.filter((row) => row.status === filter);
  // Only eligible rows count, so a row billed since selection drops out.
  const chosen = rows.filter((row) => isEligible(row) && selected.has(row.id));
  const chosenIds = new Set(chosen.map((row) => row.id));
  const property =
    props.properties.find((item) => item.id === propertyId)?.name ??
    (props.properties.length === 1
      ? props.properties[0].name
      : t("billingAllProperties"));

  function load(nextPeriod: string, nextProperty: string) {
    const same = nextPeriod === period && nextProperty === propertyId;
    setPeriod(nextPeriod);
    setPropertyId(nextProperty);
    // Keep the URL shareable without a server round trip.
    const query = new URLSearchParams({ period: nextPeriod });
    if (nextProperty) query.set("propertyId", nextProperty);
    window.history.replaceState(null, "", "?" + query);
    // A new period or property loads by itself; the same one reloads on demand.
    if (same) {
      void contracts.refetch();
      void summary.refetch();
    } else setSelected(new Set());
  }
  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  }
  function toggleAll(ids: string[], select: boolean) {
    const next = new Set(selected);
    for (const id of ids) {
      if (select) next.add(id);
      else next.delete(id);
    }
    setSelected(next);
  }
  function startGeneration() {
    if (!chosen.length || preview.isPending) return;
    preview.mutate(
      chosen.map((row) => row.id),
      {
        onSuccess: (data) => setDialog({ kind: "confirm", preview: data }),
      },
    );
  }
  function previewOne(row: BillableContract) {
    preview.mutate([row.id], {
      onSuccess: (data) => setDialog({ kind: "preview", preview: data }),
    });
  }
  function confirm(data: BillingPreview) {
    if (generate.isPending) return;
    const eligible = data.contracts.filter((row) =>
      data.eligible.includes(row.id),
    );
    setProcessing(new Set(eligible.map((row) => row.id)));
    generate.mutate(
      eligible.map((row) => ({
        id: row.id,
        expectedTotalMinor: row.totalMinor,
      })),
      {
        onSuccess: (result) => {
          setSelected(new Set());
          setDialog({ kind: "result", result });
        },
        onSettled: () => setProcessing(new Set()),
      },
    );
  }

  const ready = rows.length > 0;
  const empty = !rows.length
    ? t("billingNoContracts")
    : filter === "unbilled" && !counts.unbilled
      ? t("billingAllBilled")
      : t("billingNoneInFilter");
  const missingRate = rows.some((row) => row.issues.includes("missingRate"));
  const missingExchange = rows.some((row) =>
    row.issues.includes("missingExchangeRate"),
  );
  const missingReadings = rows.filter(
    (row) => row.status === "missingReadings",
  ).length;
  const busy = generate.isPending || preview.isPending;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 pb-20 lg:pb-0">
      <BillingPageHeader
        period={period}
        label={label}
        propertyId={propertyId}
        canCheckOverdue={props.capabilities.applyPenalties}
        onOverdue={() => setDialog({ kind: "overdue" })}
      />
      <BillingPeriodFilter
        period={period}
        propertyId={propertyId}
        properties={props.properties}
        currentYear={props.currentYear}
        loading={contracts.isFetching}
        onLoad={load}
      />
      {props.invalidPeriod && <Alert>{t("billingInvalidPeriod")}</Alert>}
      {contracts.data?.sample && (
        <p className="flex flex-wrap items-center gap-2 text-xs text-secondary-text">
          <Badge tone="warning">{t("billingSampleBadge")}</Badge>
          {t("billingSampleNote")}
        </p>
      )}
      {contracts.isError && (
        <Alert>
          {t(errorKey(contracts.error))}{" "}
          <button
            type="button"
            className="link font-semibold"
            onClick={() => contracts.refetch()}
          >
            {t("billingRetry")}
          </button>
        </Alert>
      )}
      {(preview.isError || generate.isError) && (
        <Alert>
          {t(errorKey(preview.error ?? generate.error))}{" "}
          <button
            type="button"
            className="link font-semibold"
            onClick={() => {
              preview.reset();
              generate.reset();
            }}
          >
            {t("billingClose")}
          </button>
        </Alert>
      )}
      {(missingExchange || missingRate || missingReadings > 0) && (
        <Alert tone="info" className="text-sm">
          <span className="grid gap-1">
            {missingReadings > 0 && (
              <span>
                {t("billingMissingReadingsNote", { count: missingReadings })}
              </span>
            )}
            {missingRate && <span>{t("billingMissingRate")}</span>}
            {missingExchange && <span>{t("billingMissingExchange")}</span>}
          </span>
        </Alert>
      )}
      <BillingSummaryCards
        summary={summary.data}
        loading={summary.isPending || (summary.isFetching && !summary.data)}
      />
      <div className="grid items-start gap-5 min-[1720px]:grid-cols-12">
        <div className="min-w-0 min-[1720px]:col-span-8">
          <BillableContractsTable
            rows={visible}
            total={rows.length}
            loading={contracts.isPending}
            filter={filter}
            counts={counts}
            onFilter={setFilter}
            selected={selected}
            processing={processing}
            onToggle={toggle}
            onToggleAll={toggleAll}
            onPreview={previewOne}
            period={period}
            emptyMessage={empty}
          />
        </div>
        <div className="grid items-start gap-5 lg:grid-cols-2 min-[1720px]:sticky min-[1720px]:top-[116px] min-[1720px]:col-span-4 min-[1720px]:grid-cols-1">
          <GenerateStatementsPanel
            period={period}
            periodLabel={label}
            contracts={rows}
            selected={chosenIds}
            canGenerate={props.capabilities.generate && ready}
            busy={busy}
            options={options}
            onOptions={setOptions}
            onGenerate={startGeneration}
          />
          <BillingAutomationPanel
            initial={props.automation}
            propertyId={propertyId}
            canConfigure={props.capabilities.configure}
            sample={!!contracts.data?.sample}
          />
        </div>
      </div>
      {props.capabilities.generate && chosen.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-base-300 bg-base-100 p-3 lg:hidden">
          <button
            type="button"
            className="btn btn-primary h-11 min-h-11 w-full rounded-lg font-semibold"
            disabled={busy}
            onClick={startGeneration}
          >
            {busy ? (
              <span className="loading loading-spinner loading-sm" />
            ) : (
              <BoltIcon aria-hidden="true" className="size-5" />
            )}
            {generateLabel(chosen.length, t)}
          </button>
        </div>
      )}
      {dialog?.kind === "confirm" && (
        <BillingConfirmModal
          preview={dialog.preview}
          property={property}
          periodLabel={label}
          busy={generate.isPending}
          onCancel={() => setDialog(null)}
          onPreview={() =>
            setDialog({
              kind: "preview",
              preview: dialog.preview,
              back: true,
            })
          }
          onConfirm={() => confirm(dialog.preview)}
        />
      )}
      {dialog?.kind === "preview" && (
        <BillingPreviewModal
          contracts={dialog.preview.contracts}
          period={dialog.preview.period}
          periodLabel={labelOf(dialog.preview.period, t)}
          onClose={() =>
            setDialog(
              dialog.back ? { kind: "confirm", preview: dialog.preview } : null,
            )
          }
        />
      )}
      {dialog?.kind === "result" && (
        <BillingResultModal
          result={dialog.result}
          pdf={options.pdf}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "overdue" && (
        <OverduePenaltyModal
          propertyId={propertyId}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
