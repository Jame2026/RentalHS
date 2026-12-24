"use client";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { usePropertyForms, formName } from "./usePropertyForms";
import { useTranslations } from "next-intl";
import { Modal } from "@/frontend/components/ui/Modal";
import { Alert } from "@/frontend/components/ui/Alert";
import { CheckCircleIcon } from "@/frontend/lib/icons";
import { sections, placeholderKeys } from "./propertySettingsLabels";
import styles from "./PropertySettingsForm.module.css";
import {
  settingsFields,
  settingsValues,
  validateSettings,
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
  managerEmail: "fieldEmail",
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
  formId,
  initial,
  onClose,
  onChange,
  onSaved,
}: {
  property?: PropertyDetail;
  formId?: string;
  initial?: PropertyInput;
  onClose?: () => void;
  onChange?: () => void;
  onSaved: (result: PropertyActionResult) => void;
}) {
  const t = useTranslations();
  const catalog = usePropertyForms();
  const [selection, setSelection] = useState(formId);
  const active = catalog.data?.forms.filter((f) => f.enabled) ?? [];
  const template = active.find((f) => f.id === selection) ?? active[0];
  const [values, setValues] = useState(() =>
    settingsValues(property?.profile ?? initial),
  );
  const [resetDone, setResetDone] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const save = useMutation({
    mutationFn: (input: PropertyInput) =>
      propertiesApi.saveSettings(input, property),
    onSuccess: onSaved,
  });
  // Wait for the refreshed profile and version before accepting another edit.
  const saving = save.isPending || (save.isSuccess && !save.data.sample);
  const result = validateSettings(values, property?.profile);
  const invalid = new Set(result.errors.map((e) => e.key));
  const floorConflict =
    !!property && Number(values.floors) < property.highestFloorUsed;
  if (floorConflict) invalid.add("floors");
  const count = required.filter((f) => !invalid.has(f.key)).length;

  const close = () => {
    if (!save.isPending) onClose?.();
  };
  function reset() {
    onChange?.();
    setValues(settingsValues(property?.profile ?? initial));
    setSubmitted(false);
    save.reset();
    setResetDone(true);
  }
  function change(key: string, v: string) {
    onChange?.();
    setResetDone(false);
    if (save.isError || save.isSuccess) save.reset();
    setValues((prev) => ({ ...prev, [key]: v }));
  }
  function renderField(field: (typeof settingsFields)[number]) {
    const { key, choices, flag, section } = field;
    const value = values[key],
      empty = !value.trim(),
      yes = value === "Yes";
    const id = "setting-" + key;
    // Empty fields are flagged only after Save; a wrong value is flagged as typed.
    const show = invalid.has(key) && (submitted || !empty);
    const incomplete = field.required && empty;
    const label = t(field.labelKey);
    const placeholder = placeholderKeys[key]
      ? t(placeholderKeys[key])
      : undefined;
    const caption = (
      <span>
        {label}
        {field.required && <span className="text-error-text"> *</span>}
      </span>
    );
    const toggle = flag && (
      <button
        type="button"
        role="switch"
        aria-checked={yes}
        aria-label={label}
        key={key}
        id={id}
        onClick={() => change(key, yes ? "No" : "Yes")}
        className={[
          section === 7 ? styles.amenityTile : styles.rulePill,
          yes ? styles.isOn : "",
        ].join(" ")}
      >
        {section === 7 && caption}
        <span className="shrink-0 text-sm">
          {yes ? "✓ " + t("propYes") : t("propNo")}
        </span>
      </button>
    );
    if (section === 7) return toggle;
    const numeric = /Rate$|Fee$|Months$|dueDay$|floors$/.test(key);
    const common = {
      id,
      name: key,
      value,
      "aria-required": field.required,
      "aria-invalid": show,
      "aria-describedby": show ? id + "-error" : undefined,
      className: [
        styles.formControl,
        incomplete ? styles.isRequiredEmpty : "",
        numeric || /Phone$|Number$|postalCode/.test(key) ? "tabular-nums" : "",
      ].join(" "),
    };
    return (
      <div key={key} className={styles.kvRow}>
        <label htmlFor={id} className={styles.kvLabel}>
          {caption}
        </label>
        <div className={styles.kvInputWrap}>
          {flag ? (
            <div>{toggle}</div>
          ) : choices ? (
            <select {...common} onChange={(e) => change(key, e.target.value)}>
              <option value="">-- {t("propSelect")} --</option>
              {choices.map((v) => (
                <option key={v} value={v}>
                  {key === "billing.currency" ? v : t(`${field.labelKey}_${v}`)}
                </option>
              ))}
            </select>
          ) : key === "houseRules" ? (
            <textarea
              {...common}
              rows={2}
              placeholder={placeholder}
              onChange={(e) => change(key, e.target.value)}
            />
          ) : (
            <input
              {...common}
              type={
                key === "curfew"
                  ? "time"
                  : key.endsWith("Email")
                    ? "email"
                    : "text"
              }
              inputMode={
                key.endsWith("Phone")
                  ? "tel"
                  : key === "floors" ||
                      key === "billing.dueDay" ||
                      key === "postalCode"
                    ? "numeric"
                    : numeric
                      ? "decimal"
                      : "text"
              }
              placeholder={placeholder}
              title={key === "billing.dueDay" ? t("propDueDayHint") : undefined}
              onChange={(e) => change(key, e.target.value)}
            />
          )}
          {show && (
            <p className="mt-1 text-sm text-error-text" id={id + "-error"}>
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
          )}
        </div>
      </div>
    );
  }
  function section(n: number) {
    const fields = settingsFields.filter(
      (f) =>
        f.section === n &&
        (!template?.hidden.includes(f.key) || invalid.has(f.key)),
    );
    if (!fields.length) return null;
    const mandatory = fields.filter((f) => f.required);
    const filled = mandatory.filter((f) => !invalid.has(f.key)).length;
    const enabled = fields.filter((f) => values[f.key] === "Yes").length;
    const tone = mandatory.length
      ? filled === mandatory.length
        ? styles.complete
        : styles.incomplete
      : n === 7 && enabled
        ? styles.complete
        : styles.neutral;
    return (
      <section key={n} className={styles.settingCard}>
        <div className={styles.settingCardHeader}>
          <h2 className="text-base font-semibold">
            {n}. {t(sections[n])}
          </h2>
          <span
            className={
              tone +
              " shrink-0 rounded-full px-2.5 py-0.5 tabular-nums text-sm font-semibold"
            }
          >
            {mandatory.length
              ? filled + " / " + mandatory.length
              : n === 7
                ? enabled + " " + t("propEnabled")
                : t(
                    n === 5
                      ? "propDefaultFees"
                      : n === 6
                        ? "propOptional"
                        : "propPolicies",
                  )}
          </span>
        </div>
        <div
          className={
            n === 7 ? "grid grid-cols-1 gap-2 p-3 sm:grid-cols-2" : undefined
          }
        >
          {fields.map(renderField)}
        </div>
      </section>
    );
  }
  const complete = count === required.length;
  const button = "btn border-base-300 bg-base-100 text-base";
  const Title = onClose ? "h3" : "h1";
  const form = !template ? (
    <div className="panel grid gap-3 p-4">
      {catalog.isPending ? (
        <span className="loading loading-spinner" />
      ) : (
        <Alert tone="info">
          {t(catalog.isError ? "propLoadError" : "propNoForms")}
        </Alert>
      )}
      {onClose && (
        <button className="btn" onClick={close}>
          {t("cancel")}
        </button>
      )}
    </div>
  ) : (
    <form
      noValidate
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        if (saving) return;
        setResetDone(false);
        setSubmitted(true);
        if (!result.data || invalid.size) {
          const first = settingsFields.find((f) => invalid.has(f.key));
          if (first) {
            const element = document.getElementById("setting-" + first.key);
            element?.focus({ preventScroll: true });
            element?.scrollIntoView({ block: "center" });
          }
          return;
        }
        save.mutate(result.data);
      }}
    >
      <header className={styles.toolbar}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <Title className="text-2xl font-semibold">
              {t("propFormTitle")}
            </Title>
            <label className="flex max-w-full flex-wrap items-center gap-2 text-sm">
              {t("propChooseForm")}
              <select
                className="select w-48 max-w-full"
                disabled={saving}
                value={template.id}
                onChange={(e) => setSelection(e.target.value)}
              >
                {active.map((f) => (
                  <option key={f.id} value={f.id}>
                    {formName(f, t("propStandardForm"))}
                  </option>
                ))}
              </select>
            </label>
            <label className="inline-flex items-center gap-1 rounded-md border border-base-300 bg-base-200 px-2 py-0.5 focus-within:ring-2 focus-within:ring-primary">
              <span className="text-sm text-secondary-text">
                {t("propCode")}
              </span>
              <input
                id="setting-code"
                disabled={saving}
                name="code"
                value={values.code}
                onChange={(e) => change("code", e.target.value.toUpperCase())}
                className="w-28 bg-transparent text-base tabular-nums outline-none"
                placeholder="SR-01"
                title={t("propCodeHint")}
                aria-invalid={submitted && invalid.has("code")}
              />
            </label>
          </div>
          {submitted && invalid.has("code") && (
            <p role="alert" className="text-sm text-error-text">
              {t("fieldPropertyCode")}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <output
            aria-live="polite"
            className="btn pointer-events-none cursor-default gap-2 border-base-300 bg-base-100 font-normal text-secondary-text shadow-none"
          >
            <CheckCircleIcon
              aria-hidden="true"
              className={
                "size-5 " + (complete ? "text-success-text" : "text-muted")
              }
            />
            <span className="font-semibold tabular-nums text-base-content">
              {count} / {required.length}
            </span>{" "}
            {t("propCompleted")}
          </output>
          {onClose && (
            <button type="button" className={button} onClick={close}>
              {t("cancel")}
            </button>
          )}
          <button
            type="button"
            className={button}
            disabled={saving}
            onClick={reset}
          >
            {t("propReset")}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="btn btn-primary text-base"
          >
            {t("propSaveSettings")}
          </button>
        </div>
        {save.error && (
          <Alert>{t(propertyErrorKey(save.error, "propConflict"))}</Alert>
        )}
        {resetDone && (
          <span role="status" className="text-sm text-primary-text">
            {t("propResetDone")}
          </span>
        )}
      </header>
      <fieldset
        disabled={saving}
        className="grid min-w-0 grid-cols-1 items-start gap-5 py-5 lg:grid-cols-2"
      >
        {[
          [1, 2, 3, 6],
          [4, 5, 7, 8],
        ].map((panel) => (
          <div key={panel[0]} className="grid min-w-0 gap-5">
            {panel.map(section)}
          </div>
        ))}
      </fieldset>
    </form>
  );
  return onClose ? (
    <Modal
      title={t(property ? "propEdit" : "propAdd")}
      className={
        styles.dialog +
        " w-[96vw] max-w-[1320px] bg-base-200 p-3 text-base-content"
      }
      onClose={close}
    >
      {form}
    </Modal>
  ) : (
    form
  );
}
