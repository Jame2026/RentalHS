"use client";
import { useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowPathIcon, CalendarDaysIcon } from "@/frontend/lib/icons";
import { isoToDisplay, parseDayMonthYear } from "../utils/ledger-format";

function DateField({
  label,
  value,
  onChange,
  invalid,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
}) {
  const id = useId();
  const picker = useRef<HTMLInputElement>(null);
  const t = useTranslations();
  return (
    <div className="grid w-full gap-1 sm:w-44">
      <label htmlFor={id} className="text-sm font-medium khmer-safe">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          className={`input h-10 w-full pr-10 tabular-nums ${invalid ? "input-error" : ""}`}
          placeholder="dd/mm/yyyy"
          inputMode="numeric"
          autoComplete="off"
          aria-invalid={invalid}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className="btn btn-ghost btn-sm absolute right-1 top-1 h-8 min-h-8 w-8 p-0"
          aria-label={`${label} — ${t("ledgerColDate")}`}
          onClick={() => picker.current?.showPicker?.()}
        >
          <CalendarDaysIcon aria-hidden="true" className="size-5" />
        </button>
        <input
          ref={picker}
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 right-0 size-px opacity-0"
          value={parseDayMonthYear(value) ?? ""}
          onChange={(event) => onChange(isoToDisplay(event.target.value))}
        />
      </div>
    </div>
  );
}

// Dates are typed or picked as DD/MM/YYYY; both ends are optional and
// inclusive. Apply validates before anything is fetched.
export function LedgerDateFilter({
  from,
  to,
  onApply,
}: {
  from: string;
  to: string;
  onApply: (range: { from: string; to: string }) => void;
}) {
  const t = useTranslations();
  const [draftFrom, setDraftFrom] = useState(isoToDisplay(from));
  const [draftTo, setDraftTo] = useState(isoToDisplay(to));
  const [error, setError] = useState<"format" | "range" | null>(null);
  const fromIso = draftFrom.trim() ? parseDayMonthYear(draftFrom) : "";
  const toIso = draftTo.trim() ? parseDayMonthYear(draftTo) : "";
  function apply() {
    if (fromIso === null || toIso === null) return setError("format");
    if (fromIso && toIso && fromIso > toIso) return setError("range");
    setError(null);
    onApply({ from: fromIso, to: toIso });
  }
  function reset() {
    setDraftFrom("");
    setDraftTo("");
    setError(null);
    onApply({ from: "", to: "" });
  }
  return (
    <form
      className="grid gap-2"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        apply();
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <DateField
          label={t("ledgerFrom")}
          value={draftFrom}
          onChange={setDraftFrom}
          invalid={error !== null && (fromIso === null || error === "range")}
        />
        <DateField
          label={t("ledgerTo")}
          value={draftTo}
          onChange={setDraftTo}
          invalid={error !== null && (toIso === null || error === "range")}
        />
        <div className="flex gap-2">
          <button
            type="submit"
            className="btn btn-sm h-10 min-h-10 rounded-lg border-base-300 bg-base-100 px-4 font-semibold"
          >
            {t("ledgerApply")}
          </button>
          {(from || to || draftFrom || draftTo) && (
            <button
              type="button"
              className="btn btn-ghost btn-sm h-10 min-h-10 rounded-lg"
              onClick={reset}
            >
              <ArrowPathIcon aria-hidden="true" className="size-4" />
              {t("ledgerReset")}
            </button>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-error-text khmer-safe">
          {error === "range" ? t("ledgerInvalidRange") : t("ledgerInvalidDate")}
        </p>
      )}
    </form>
  );
}
