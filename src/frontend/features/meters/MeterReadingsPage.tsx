"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type KeyboardEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  readingValue,
  utilities,
  type UtilityKind,
} from "@/shared/schemas/meter-reading.schema";
import type {
  MeterCell,
  MeterReadingRow,
  MeterReadingsView,
  ReadingOutcome,
  SaveReadingsResult,
} from "@/shared/types/meter-reading.types";
import { localName } from "@/shared/utils/localized";
import { Alert } from "@/frontend/components/ui/Alert";
import { Badge, type BadgeTone } from "@/frontend/components/ui/Badge";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import {
  BeakerIcon,
  BoltIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  KeyIcon,
} from "@/frontend/lib/icons";
import { BillingPeriodFilter } from "../billing/components/BillingPeriodFilter";
import { BillingSummaryCard } from "../billing/components/BillingSummaryCard";
import { formatMinor, periodLabel } from "../billing/utils/billing-format";
import { ReplaceMeterModal } from "./ReplaceMeterModal";

type State = "saved" | "missing" | "wrong" | "unsaved" | "billed";
const tones: Record<State, BadgeTone> = {
  saved: "success",
  missing: "warning",
  wrong: "error",
  unsaved: "info",
  billed: "neutral",
};
const units = { electricity: "kWh", water: "m³" } as const;
const labels = { electricity: "mtrElectricity", water: "mtrWater" } as const;
const outcomes: Partial<Record<ReadingOutcome, string>> = {
  billed: "mtrBilledError",
  needsStart: "mtrNeedsStart",
  tooEarly: "mtrTooEarly",
  failed: "mtrFailed",
};

// Readings have at most four decimals, so whole ten-thousandths are exact.
const parts = (value: string) => {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(4, "0"));
};
const show = (value: bigint) => {
  const whole = (value / 10000n).toLocaleString("en-US");
  const fraction = (value % 10000n)
    .toString()
    .padStart(4, "0")
    .replace(/0+$/, "");
  return whole + (fraction ? "." + fraction : "");
};
const keyOf = (row: MeterReadingRow, utility: UtilityKind) =>
  `${row.contractId}:${utility}`;

type Draft = { value: string; newMeter: boolean };
type Problem = { outcome: ReadingOutcome; limit?: string };

function inspect(cell: MeterCell, draft: Draft | undefined, billed: boolean) {
  const typed = draft?.value.trim() ?? cell.current ?? "";
  const parsed = readingValue.safeParse(typed);
  const newMeter = draft?.newMeter ?? false;
  const previous = cell.previous ?? (newMeter ? "0" : null);
  const changed = typed !== (cell.current ?? "");
  let usage: bigint | null = null;
  let error: "number" | "lower" | "needsStart" | null = null;
  if (typed) {
    if (!parsed.success) error = "number";
    else if (previous === null) error = "needsStart";
    else if (parts(parsed.data) < parts(previous)) error = "lower";
    else usage = parts(parsed.data) - parts(previous) + parts(cell.earlier);
  }
  let state: State | null = "saved";
  if (billed) state = "billed";
  else if (error) state = "wrong";
  else if (!typed) state = cell.kind === "metered" ? "missing" : null;
  else if (changed) state = "unsaved";
  return { typed, previous, usage, error, state, changed: changed && !!typed };
}

function chargeOf(cell: MeterCell, usage: bigint | null) {
  if (usage === null || !cell.rate) return null;
  const { unitPrice, currency } = cell.rate;
  const amount =
    (Number(usage) / 10000) *
    Number(unitPrice) *
    (currency === "USD" ? 100 : 1);
  return formatMinor(BigInt(Math.round(amount)), currency);
}

export function MeterReadingsPage({
  initial,
  currentYear,
}: {
  initial: MeterReadingsView;
  currentYear: number;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [problems, setProblems] = useState<Record<string, Problem>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  const [replacing, setReplacing] = useState<MeterReadingRow | null>(null);
  const { period, propertyId, place } = view;
  const query = new URLSearchParams({
    period,
    ...(propertyId ? { propertyId } : {}),
  });

  const rows = view.rows.map((row) => {
    const cells = utilities.map((utility) => ({
      utility,
      cell: row[utility],
      ...inspect(row[utility], drafts[keyOf(row, utility)], row.billed),
    }));
    const has = (wanted: State) =>
      cells.some(
        (cell) =>
          cell.state === wanted ||
          (wanted === "wrong" && problems[keyOf(row, cell.utility)]),
      );
    const state: State =
      (["billed", "wrong", "missing", "unsaved"] as const).find(has) ?? "saved";
    return { row, cells, state };
  });
  const dirty = rows.flatMap(({ row, cells }) =>
    row.billed
      ? []
      : cells.filter((cell) => cell.changed).map((cell) => ({ row, ...cell })),
  );
  const unsaved = dirty.length > 0;
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  const done = rows.filter(
    ({ state }) => state === "saved" || state === "billed",
  ).length;
  const wrong = rows.filter(
    ({ state }) => state === "wrong" || state === "missing",
  ).length;
  const total = (utility: UtilityKind) =>
    show(
      rows.reduce(
        (sum, { cells }) =>
          sum + (cells.find((cell) => cell.utility === utility)?.usage ?? 0n),
        0n,
      ),
    );

  // A rate is named only when every listed room shares it.
  const rates = utilities.flatMap((utility) => {
    const known = new Set(
      view.rows.flatMap((row) => {
        const { kind, rate } = row[utility];
        return kind === "metered" && rate
          ? [`${rate.currency}:${Number(rate.unitPrice)}`]
          : [];
      }),
    );
    if (known.size !== 1) return [];
    const [currency, price] = [...known][0].split(":");
    return [
      t("mtrRate", {
        utility: t(labels[utility]),
        rate:
          currency === "KHR"
            ? Number(price).toLocaleString("en-US") + "៛"
            : "$" + price,
        unit: units[utility],
      }),
    ];
  });

  function edit(key: string, change: Partial<Draft>, cell: MeterCell) {
    setDrafts((current) => ({
      ...current,
      [key]: {
        ...(current[key] ?? { value: cell.current ?? "", newMeter: false }),
        ...change,
      },
    }));
    setProblems((current) =>
      Object.fromEntries(Object.entries(current).filter(([id]) => id !== key)),
    );
    setNotice(null);
  }

  async function reload(keep: Record<string, Draft>) {
    const response = await fetch("/api/v1/meter-readings?" + query);
    if (!response.ok) throw new Error();
    setView((await response.json()) as MeterReadingsView);
    setDrafts(keep);
  }

  async function save() {
    if (dirty.some((cell) => cell.error))
      return setNotice({ tone: "error", text: t("mtrFixFirst") });
    setBusy(true);
    setNotice(null);
    try {
      const response = await fetch("/api/v1/meter-readings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          period,
          readings: dirty.map(({ row, utility, typed }) => ({
            contractId: row.contractId,
            utility,
            value: typed,
            newMeter: drafts[keyOf(row, utility)]?.newMeter ?? false,
          })),
        }),
      });
      if (!response.ok) throw new Error();
      const { results } = (await response.json()) as SaveReadingsResult;
      const failed = results.filter(
        ({ outcome }) => outcome !== "saved" && outcome !== "unchanged",
      );
      const failedKeys = failed.map(
        (row) => `${row.contractId}:${row.utility}`,
      );
      // Numbers that were refused stay in the form to be corrected.
      await reload(
        Object.fromEntries(failedKeys.map((key) => [key, drafts[key]])),
      );
      setProblems(
        Object.fromEntries(
          failed.map((row, index) => [failedKeys[index], row]),
        ),
      );
      setNotice(
        failed.length
          ? { tone: "error", text: t("mtrSomeWrong", { count: failed.length }) }
          : { tone: "success", text: t("mtrSaved", { count: results.length }) },
      );
    } catch {
      setNotice({ tone: "error", text: t("mtrFailed") });
    } finally {
      setBusy(false);
    }
  }

  // Enter moves down the list, so a round of the building needs no mouse.
  function next(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const inputs = [
      ...document.querySelectorAll<HTMLInputElement>(
        "input[data-reading]:enabled",
      ),
    ];
    inputs[inputs.indexOf(event.currentTarget) + 1]?.focus();
  }

  function message(
    row: MeterReadingRow,
    item: (typeof rows)[number]["cells"][number],
  ) {
    const problem = problems[keyOf(row, item.utility)];
    if (item.error === "number") return t("mtrNumber");
    if (item.error === "lower")
      return t("mtrLower", { previous: show(parts(item.previous!)) });
    if (item.error === "needsStart") return t("mtrNeedsStart");
    if (problem?.outcome === "lower")
      return t("mtrLower", { previous: problem.limit ?? "" });
    if (problem?.outcome === "higher")
      return t("mtrHigher", { next: problem.limit ?? "" });
    return problem ? t(outcomes[problem.outcome] ?? "mtrFailed") : "";
  }

  const caption = (text: string) => (
    <span className="mb-1 block text-xs text-secondary-text khmer-safe lg:hidden">
      {text}
    </span>
  );
  const head =
    "caps bg-table-head px-3 py-3 text-xs font-semibold text-secondary-text khmer-safe";
  const td =
    "min-w-0 lg:border-b lg:border-base-300 lg:px-3 lg:py-3 lg:align-top";

  return (
    <div className="grid gap-5">
      <PageHeader
        title={t("meterReadings")}
        subtitle={
          t("mtrSubtitle", { period: periodLabel(period, t) }) +
          (place
            ? " · " +
              [localName(place.name, place.nameKm, locale), place.area]
                .filter(Boolean)
                .join(", ")
            : "")
        }
        actions={
          <>
            {view.canBill && (
              <Link
                className="btn h-10 min-h-10 border-base-300 bg-base-100"
                href={`/${locale}/billing?${query}`}
              >
                {t("mtrGenerate")}
              </Link>
            )}
            <button
              type="button"
              className="btn btn-primary h-10 min-h-10"
              disabled={!unsaved || busy || !view.canSave || view.sample}
              onClick={save}
            >
              {busy && <span className="loading loading-spinner loading-sm" />}
              {t("mtrSave")}
            </button>
          </>
        }
      />
      <BillingPeriodFilter
        period={period}
        propertyId={propertyId ?? ""}
        properties={view.properties}
        currentYear={currentYear}
        loading={false}
        onLoad={(month, property) =>
          router.push(
            `/${locale}/meter-readings?${new URLSearchParams({ period: month, ...(property ? { propertyId: property } : {}) })}`,
          )
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <BillingSummaryCard
          icon={KeyIcon}
          tone="primary"
          label={t("mtrToRead")}
          values={[String(rows.length)]}
        />
        <BillingSummaryCard
          icon={CheckCircleIcon}
          tone="success"
          label={t("mtrCompleted")}
          values={[String(done)]}
        />
        <BillingSummaryCard
          icon={ExclamationTriangleIcon}
          tone="warning"
          label={t("mtrMissingCount")}
          values={[String(wrong)]}
        />
        <BillingSummaryCard
          icon={BoltIcon}
          tone="error"
          label={t("mtrTotalElectricity")}
          values={[total("electricity") + " kWh"]}
        />
        <BillingSummaryCard
          icon={BeakerIcon}
          tone="info"
          label={t("mtrTotalWater")}
          values={[total("water") + " m³"]}
        />
      </div>
      <Alert tone="info" className="khmer-safe">
        <span>
          <b>{t("mtrHint")}</b> {t("mtrFormula")}
        </span>
      </Alert>
      {view.sample && <Alert tone="info">{t("mtrDemo")}</Alert>}
      {!view.canSave && <Alert tone="info">{t("mtrFuture")}</Alert>}
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      <section
        className="panel relative min-w-0 overflow-hidden"
        aria-label={t("meterReadings")}
      >
        {rows.length ? (
          <table className="block w-full text-sm lg:table lg:border-separate lg:border-spacing-0">
            <thead className="hidden lg:table-header-group">
              <tr>
                <th scope="col" className={head + " text-left"}>
                  {t("mtrRoom")}
                </th>
                <th scope="col" className={head + " text-left"}>
                  {t("mtrTenant")}
                </th>
                {utilities.flatMap((utility) =>
                  (
                    ["mtrPreviousShort", "mtrCurrentShort", "mtrUsage"] as const
                  ).map((key) => (
                    <th
                      key={utility + key}
                      scope="col"
                      className={`${head} ${key === "mtrCurrentShort" ? "text-left" : "text-right"}`}
                    >
                      <span className="block">{t(labels[utility])}</span>
                      <span className="block">{t(key)}</span>
                    </th>
                  )),
                )}
                <th scope="col" className={head + " text-left"}>
                  {t("mtrStatus")}
                </th>
              </tr>
            </thead>
            <tbody className="block lg:table-row-group">
              {rows.map(({ row, cells, state }) => (
                <tr
                  key={row.contractId}
                  className="grid grid-cols-[1fr_1.4fr_1fr] gap-3 border-t border-base-300 p-4 first:border-t-0 lg:table-row lg:p-0"
                >
                  <th
                    scope="row"
                    className={`${td} text-left text-base font-semibold text-primary-text lg:text-sm`}
                  >
                    {row.room}
                  </th>
                  <td className={`${td} col-span-2`}>
                    <span className="block khmer-safe">
                      {localName(row.tenant, row.tenantKm, locale) || "—"}
                    </span>
                    {!propertyId && view.properties.length > 1 && (
                      <span className="block text-xs text-secondary-text khmer-safe">
                        {row.property}
                      </span>
                    )}
                  </td>
                  {cells.flatMap((item) => {
                    const { utility, cell } = item;
                    const key = keyOf(row, utility);
                    const text = message(row, item);
                    const charge = chargeOf(cell, item.usage);
                    if (cell.kind === "flat")
                      return [
                        <td
                          key={key}
                          colSpan={3}
                          className={`${td} col-span-3 text-center text-secondary-text`}
                        >
                          <span className="lg:hidden">
                            {t(labels[utility])}:{" "}
                          </span>
                          {t("mtrFlat")}
                        </td>,
                      ];
                    return [
                      <td
                        key={key + "p"}
                        className={`${td} tabular-nums lg:text-right`}
                      >
                        {caption(
                          `${t(labels[utility])} · ${t("mtrPreviousShort")}`,
                        )}
                        <span className="block py-2">
                          {item.previous === null
                            ? "—"
                            : show(parts(item.previous))}
                        </span>
                      </td>,
                      <td key={key + "c"} className={td}>
                        {caption(t("mtrCurrentShort"))}
                        <input
                          data-reading
                          inputMode="decimal"
                          autoComplete="off"
                          className={`input h-10 w-full tabular-nums lg:w-28 ${text ? "input-error" : item.state === "missing" ? "input-warning" : ""}`}
                          aria-label={t("mtrInput", {
                            utility: t(labels[utility]),
                            room: row.room,
                          })}
                          aria-invalid={!!text}
                          aria-describedby={text ? key + "-error" : undefined}
                          value={drafts[key]?.value ?? cell.current ?? ""}
                          disabled={row.billed || !view.canSave || busy}
                          onKeyDown={next}
                          onChange={(event) =>
                            edit(key, { value: event.target.value }, cell)
                          }
                        />
                        {cell.previous === null && !row.billed && (
                          <label className="mt-1.5 flex items-start gap-2 text-xs font-normal khmer-safe">
                            <input
                              type="checkbox"
                              className="checkbox checkbox-xs checkbox-primary mt-0.5"
                              checked={drafts[key]?.newMeter ?? false}
                              disabled={!view.canSave || busy}
                              onChange={(event) =>
                                edit(
                                  key,
                                  { newMeter: event.target.checked },
                                  cell,
                                )
                              }
                            />
                            {t("mtrNew")}
                          </label>
                        )}
                        {text && (
                          <p
                            id={key + "-error"}
                            role="alert"
                            className="mt-1 text-xs text-error-text khmer-safe lg:max-w-44"
                          >
                            {text}
                          </p>
                        )}
                      </td>,
                      <td
                        key={key + "u"}
                        className={`${td} text-right tabular-nums`}
                      >
                        {caption(t("mtrUsage"))}
                        <span className="block whitespace-nowrap font-semibold">
                          {item.usage === null
                            ? "—"
                            : `${show(item.usage)} ${units[utility]}`}
                        </span>
                        {charge && (
                          <span className="block whitespace-nowrap text-xs text-secondary-text">
                            {charge}
                          </span>
                        )}
                        {cell.earlier !== "0" && (
                          <span className="block text-xs text-secondary-text khmer-safe">
                            {t("mtrEarlier", {
                              usage: show(parts(cell.earlier)),
                            })}
                          </span>
                        )}
                      </td>,
                    ];
                  })}
                  <td
                    className={`${td} col-span-3 flex items-center justify-between gap-3 lg:table-cell`}
                  >
                    <Badge tone={tones[state]} className="h-auto py-0.5">
                      {t("mtrState_" + state)}
                    </Badge>
                    {!row.billed &&
                      view.canSave &&
                      !view.sample &&
                      cells.some(({ cell }) => cell.meterId) && (
                        <button
                          type="button"
                          className="link link-hover block text-xs text-primary-text khmer-safe lg:mt-1"
                          onClick={() => setReplacing(row)}
                        >
                          {t("mtrReplace")}
                          <span className="sr-only"> {row.room}</span>
                        </button>
                      )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="p-6">
            <EmptyState>{t("mtrNone")}</EmptyState>
          </div>
        )}
      </section>
      <p className="text-sm text-secondary-text khmer-safe">
        {rates.map((rate) => rate + " ")}
        {t("mtrRateNote", {
          month: t(
            `billingMonth${String((Number(period.slice(5)) % 12) + 1).padStart(2, "0")}`,
          ),
        })}
      </p>
      {replacing && (
        <ReplaceMeterModal
          row={replacing}
          period={period}
          onClose={() => setReplacing(null)}
          onSaved={async () => {
            setReplacing(null);
            await reload(drafts).catch(() => router.refresh());
            setNotice({ tone: "success", text: t("mtrReplaced") });
          }}
        />
      )}
    </div>
  );
}
