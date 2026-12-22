"use client";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Modal } from "@/frontend/components/ui/Modal";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import {
  settingsFields,
  settingsSections,
  settingsValues,
  validateSettings,
  displayOption,
} from "@/shared/schemas/property-settings";
import type { PropertyInput } from "@/shared/schemas/property.schema";
import type {
  PropertyDetail,
  PropertyActionResult,
} from "@/shared/types/property.types";
import { propertiesApi, propertyErrorKey } from "../api/properties.api";

const hints: Record<string, string> = {
  name: "fieldPropertyName",
  code: "fieldPropertyCode",
  floors: "fieldFloors",
  ownerPhone: "fieldPhone",
  managerPhone: "fieldPhone",
  ownerEmail: "fieldEmail",
  "billing.electricityRate": "fieldRate",
  "billing.waterRate": "fieldRate",
  "billing.dueDay": "fieldDueDay",
  "billing.depositMonths": "fieldDepositMonths",
  curfew: "excelTime",
};
const required = settingsFields.filter((f) => f.required);
export function PropertySettingsForm({
  property,
  initial,
  onClose,
  onSaved,
}: {
  property?: PropertyDetail;
  initial?: PropertyInput;
  onClose: () => void;
  onSaved: (result: PropertyActionResult) => void;
}) {
  const t = useTranslations();
  const [values, setValues] = useState(() =>
    settingsValues(property?.profile ?? initial),
  );
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const save = useMutation({
    mutationFn: (input: PropertyInput) =>
      propertiesApi.saveSettings(input, property),
    onSuccess: onSaved,
  });
  const result = validateSettings(values, property?.profile);
  const invalid = new Set(result.errors.map((e) => e.key));
  const floorConflict =
    !!property && Number(values.floors) < property.highestFloorUsed;
  if (floorConflict) invalid.add("floors");
  const count = required.filter((f) => !invalid.has(f.key)).length;
  const close = () => {
    if (!save.isPending) onClose();
  };
  function renderField(field: (typeof settingsFields)[number]) {
    const { key, label, choices, flag } = field;
    const value = values[key],
      empty = !value.trim(),
      yes = value === "Yes";
    const change = (v: string) => setValues((prev) => ({ ...prev, [key]: v }));
    if (flag)
      return (
        <button
          key={key}
          type="button"
          role="switch"
          aria-checked={yes}
          onClick={() => change(yes ? "No" : "Yes")}
          className={`flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg border p-2 text-left text-sm khmer-safe ${yes ? "border-[#059669] bg-[#ECFDF5] text-[#065f46]" : "border-slate-200 bg-white text-slate-700"}`}
        >
          {label}
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${yes ? "bg-[#059669] text-white" : "bg-slate-100 text-slate-600"}`}
          >
            {yes ? "បាទ / Yes" : "ទេ / No"}
          </span>
        </button>
      );
    const show = invalid.has(key) && (submitted || touched[key] || !empty);
    const id = "setting-" + key;
    const common = {
      id,
      name: key,
      value,
      "aria-required": field.required,
      "aria-invalid": !!show,
      "aria-describedby": show ? id + "-error" : undefined,
      onBlur: () => setTouched((prev) => ({ ...prev, [key]: true })),
      className:
        "w-full min-w-0 scroll-mt-32 rounded-md border px-3 py-2 text-base text-slate-900 outline-offset-2 focus:outline-2 focus:outline-[#1E3A5F] " +
        (show || (field.required && empty)
          ? "border-[#D97706] bg-[#FFFBEB]"
          : "border-slate-300 bg-white"),
    };
    return (
      <div
        key={key}
        className={`min-w-0 ${["address", "name", "houseRules", "billing.bankName"].includes(key) ? "sm:col-span-2" : ""}`}
      >
        <label
          htmlFor={id}
          className="mb-1 block text-sm font-medium text-[#1E3A5F] khmer-safe"
        >
          {label}
        </label>
        {choices ? (
          <select {...common} onChange={(e) => change(e.target.value)}>
            {choices.map((v) => (
              <option key={v} value={v}>
                {displayOption(v)}
              </option>
            ))}
          </select>
        ) : key === "houseRules" ? (
          <textarea
            {...common}
            rows={3}
            onChange={(e) => change(e.target.value)}
          />
        ) : (
          <input
            {...common}
            type="text"
            inputMode={
              key.endsWith("Phone")
                ? "tel"
                : key === "floors" || key === "billing.dueDay"
                  ? "numeric"
                  : /Rate$|Fee$|Months$/.test(key)
                    ? "decimal"
                    : "text"
            }
            placeholder={
              key === "code" ? "SR-01" : key === "curfew" ? "HH:mm" : undefined
            }
            onChange={(e) => change(e.target.value)}
          />
        )}
        {show ? (
          <p className="mt-1 text-sm text-amber-900" id={id + "-error"}>
            {empty
              ? t("fieldRequired")
              : key === "floors" && floorConflict
                ? t("fieldFloorsUsed", {
                    floor: String(property?.highestFloorUsed),
                  })
                : hints[key]
                  ? t(hints[key])
                  : key.endsWith("Fee")
                    ? t(
                        values["billing.currency"] === "KHR"
                          ? "fieldFeeKhr"
                          : "fieldFee",
                      )
                    : t("fieldInvalid")}
          </p>
        ) : key === "billing.dueDay" ? (
          <p className="text-xs text-slate-600">{t("propDueDayHint")}</p>
        ) : key === "code" && !property ? (
          <p className="text-xs text-slate-600">{t("propCodeHint")}</p>
        ) : null}
      </div>
    );
  }
  return (
    <Modal
      title={t(property ? "propEdit" : "propAdd")}
      className="w-[96vw] max-w-6xl bg-[#EEF2F6] p-3 text-[#1E3A5F] sm:p-5"
      onClose={close}
    >
      <form
        noValidate
        className="grid min-w-0 gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          setSubmitted(true);
          if (!result.data || invalid.size) {
            const first = settingsFields.find((f) => invalid.has(f.key));
            if (first) document.getElementById("setting-" + first.key)?.focus();
            return;
          }
          save.mutate(result.data);
        }}
      >
        <header className="top-0 z-10 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm md:sticky">
          <div className="min-w-0 sm:w-64">
            {renderField(settingsFields[0])}
          </div>
          <output
            aria-live="polite"
            className={`rounded-full px-3 py-2 font-semibold tabular-nums ${count === required.length ? "bg-[#ECFDF5] text-[#047857]" : "bg-[#FFFBEB] text-amber-800"}`}
          >
            {count} / {required.length} Required · ចាំបាច់
          </output>
          <div className="flex gap-2">
            <Button
              disabled={save.isPending}
              className="border-slate-300 bg-white text-slate-800"
              onClick={close}
            >
              {t("cancel")}
            </Button>
            <Button
              type="submit"
              disabled={save.isPending || save.isSuccess}
              className="border-0 bg-[#1E3A5F] text-white"
            >
              {t("save")}
            </Button>
          </div>
        </header>
        {save.error && (
          <Alert>{t(propertyErrorKey(save.error, "propConflict"))}</Alert>
        )}
        <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
          {[
            [1, 2, 3],
            [4, 5, 6, 7, 8],
          ].map((panel) => (
            <div key={panel[0]} className="grid min-w-0 gap-4">
              {panel.map((n) => (
                <section
                  key={n}
                  className="min-w-0 rounded-xl border border-slate-200 bg-white p-4"
                >
                  <h3 className="mb-3 flex items-center gap-2 border-b border-slate-200 pb-3 text-base font-semibold khmer-safe">
                    <span className="grid size-7 shrink-0 place-items-center rounded-md bg-[#1E3A5F] text-sm text-white">
                      {n}
                    </span>
                    {settingsSections[n]}
                  </h3>
                  <div
                    className={`grid min-w-0 gap-3 ${n === 7 ? "grid-cols-2" : "sm:grid-cols-2"}`}
                  >
                    {settingsFields
                      .filter((f) => f.section === n)
                      .map(renderField)}
                  </div>
                </section>
              ))}
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-2 md:hidden">
          <Button
            disabled={save.isPending}
            className="bg-white text-slate-800"
            onClick={close}
          >
            {t("cancel")}
          </Button>
          <Button
            type="submit"
            disabled={save.isPending || save.isSuccess}
            className="border-0 bg-[#1E3A5F] text-white"
          >
            {t("save")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
