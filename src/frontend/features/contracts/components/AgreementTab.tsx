"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type {
  AgreementFieldKey,
  AgreementGender,
  ContractAgreementView,
} from "@/shared/types/agreement.types";
import {
  buildAgreementFieldValues,
  defaultOpeningParagraphEn,
  defaultOpeningParagraphKm,
  defaultSignatureLineEn,
  defaultSignatureLineKm,
  findClauseBlanks,
  findMissingAgreementFields,
  renderAgreementParts,
  type AgreementLanguage,
} from "@/shared/utils/agreement-template";
import { Alert } from "@/frontend/components/ui/Alert";
import { Badge } from "@/frontend/components/ui/Badge";
import { Button } from "@/frontend/components/ui/Button";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { Select } from "@/frontend/components/ui/Select";
import { CheckCircleIcon, LockClosedIcon } from "@/frontend/lib/icons";
import { agreementsApi } from "../api/agreements.api";
import { AgreementPreview } from "./AgreementPreview";
import { CambodiaAddressInput } from "./CambodiaAddressInput";

type TenantForm = {
  sex: AgreementGender | "";
  year: string;
  occupation: string;
  nationalId: string;
  homeAddress: string;
  ethnicity: string;
  phone: string;
};

function tenantToForm(agreement: ContractAgreementView): TenantForm {
  const t = agreement.tenant;
  return {
    sex: t?.sex ?? "",
    year:
      t?.year !== null && t?.year !== undefined
        ? String(t.year)
        : t?.birthDate
          ? t.birthDate.slice(0, 4)
          : "",
    occupation: t?.occupation ?? "",
    nationalId: t?.nationalId ?? "",
    homeAddress: t?.homeAddress ?? "",
    ethnicity: t?.ethnicity ?? "",
    phone: t?.phone ?? "",
  };
}

function monthsBetween(startDate: string, endDate: string | null) {
  if (!endDate) return null;
  const s = new Date(startDate + "T00:00:00Z");
  const e = new Date(endDate + "T00:00:00Z");
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e <= s)
    return 0;
  const months =
    (e.getUTCFullYear() - s.getUTCFullYear()) * 12 +
    (e.getUTCMonth() - s.getUTCMonth()) +
    (e.getUTCDate() >= s.getUTCDate() ? 0 : -1);
  return Math.max(1, months);
}

const emptyInputClass =
  "border-amber-400 bg-amber-50/40 focus:border-amber-500 dark:border-amber-500/70 dark:bg-amber-500/10";

const editableClauseFieldKeys: AgreementFieldKey[] = [
  "rent",
  "deposit",
  "electricity_rate",
  "water_rate",
  "due_day",
  "late_fee",
  "cutoff_day",
  "sign_date",
];

export function AgreementTab({
  contractId,
  canManage,
  language,
  onLanguageChange,
  onStatusChange,
  onRecordLoaded,
}: {
  contractId: string;
  canManage: boolean;
  language: AgreementLanguage;
  onLanguageChange: (language: AgreementLanguage) => void;
  onStatusChange?: () => void;
  onRecordLoaded?: (agreement: ContractAgreementView | null) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [agreement, setAgreement] = useState<ContractAgreementView | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmRefresh, setConfirmRefresh] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [tenantForm, setTenantForm] = useState<TenantForm>({
    sex: "",
    year: "",
    occupation: "",
    nationalId: "",
    homeAddress: "",
    ethnicity: "",
    phone: "",
  });
  const [savedTenantJson, setSavedTenantJson] = useState("");
  const [minStayInput, setMinStayInput] = useState("6");
  const [savedMinStay, setSavedMinStay] = useState(6);
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const [savedCustomJson, setSavedCustomJson] = useState("{}");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    agreementsApi
      .getRecord(contractId)
      .then((data) => {
        if (!active) return;
        setAgreement(data);
        onRecordLoaded?.(data);
        if (data) {
          const form = tenantToForm(data);
          setTenantForm(form);
          setSavedTenantJson(JSON.stringify(form));
          setMinStayInput(String(data.minStayMonths));
          setSavedMinStay(data.minStayMonths);
          const custom = data.snapshot.customValues ?? {};
          setCustomValues(custom);
          setSavedCustomJson(JSON.stringify(custom));
        }
      })
      .catch(() => {
        if (active) setError(t("cagLoadError"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [contractId, t]); // eslint-disable-line react-hooks/exhaustive-deps

  const locked =
    !!agreement &&
    agreement.signedAt !== null &&
    agreement.signedFilePaths.length > 0;
  const editable = canManage && !locked;

  // Autosave tenant profile edits while typing (disabled once signed/locked).
  const tenantJson = JSON.stringify(tenantForm);
  useEffect(() => {
    if (!agreement || !editable || tenantJson === savedTenantJson) return;
    const timer = window.setTimeout(async () => {
      try {
        const yearNum = tenantForm.year.trim()
          ? Number(tenantForm.year.trim())
          : null;
        if (
          yearNum !== null &&
          (!Number.isInteger(yearNum) || yearNum < 1900 || yearNum > 2100)
        ) {
          return;
        }
        const updated = await agreementsApi.updateTenant(contractId, {
          sex: tenantForm.sex,
          year: yearNum,
          occupation: tenantForm.occupation,
          nationalId: tenantForm.nationalId,
          homeAddress: tenantForm.homeAddress,
          ethnicity: tenantForm.ethnicity,
          phone: tenantForm.phone,
        });
        setAgreement(updated);
        onRecordLoaded?.(updated);
        setSavedTenantJson(tenantJson);
      } catch {
        setError(t("cagSaveError"));
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [
    agreement,
    editable,
    tenantJson,
    savedTenantJson,
    tenantForm,
    contractId,
    onRecordLoaded,
    t,
  ]);

  // Autosave contract-only minStayMonths.
  useEffect(() => {
    if (!agreement || !editable) return;
    const num = Number(minStayInput);
    if (!Number.isInteger(num) || num < 1 || num > 120 || num === savedMinStay)
      return;
    const timer = window.setTimeout(async () => {
      try {
        const updated = await agreementsApi.updateRecord(contractId, {
          minStayMonths: num,
        });
        setAgreement(updated);
        onRecordLoaded?.(updated);
        setSavedMinStay(num);
      } catch {
        setError(t("cagSaveError"));
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [agreement, editable, minStayInput, savedMinStay, contractId, onRecordLoaded, t]);

  // Autosave user-entered clause field overrides.
  const customJson = JSON.stringify(customValues);
  useEffect(() => {
    if (!agreement || !editable || customJson === savedCustomJson) return;
    const timer = window.setTimeout(async () => {
      try {
        const updated = await agreementsApi.updateRecord(contractId, {
          customValues,
        });
        setAgreement(updated);
        onRecordLoaded?.(updated);
        setSavedCustomJson(customJson);
      } catch {
        setError(t("cagSaveError"));
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [
    agreement,
    editable,
    customJson,
    savedCustomJson,
    customValues,
    contractId,
    onRecordLoaded,
    t,
  ]);

  const baseLiveValues = useMemo<Partial<Record<AgreementFieldKey, string>>>(() => {
    if (!agreement) return {};
    return buildAgreementFieldValues(
      {
        rent: agreement.rent,
        deposit: agreement.deposit,
        startDate: agreement.startDate,
        minStayMonths: Number(minStayInput) || agreement.minStayMonths,
        dueDay: agreement.snapshot.rules.dueDay,
        lateFeePerDay: agreement.snapshot.rules.lateFeePerDay,
        cutoffDay: agreement.snapshot.rules.cutoffDay,
        electricityRate: agreement.electricityRate,
        waterRate: agreement.waterRate,
        room: agreement.room,
        propertyAddress: agreement.propertyAddress,
        tenant: agreement.tenant
          ? {
              name:
                language === "en"
                  ? agreement.tenant.name || agreement.tenant.nameKm
                  : agreement.tenant.nameKm || agreement.tenant.name,
              sex: tenantForm.sex,
              year: tenantForm.year.trim()
                ? Number(tenantForm.year.trim())
                : null,
              birthDate: agreement.tenant.birthDate,
              ethnicity: tenantForm.ethnicity,
              occupation: tenantForm.occupation,
              nationalId: tenantForm.nationalId,
              homeAddress: tenantForm.homeAddress,
              phone: tenantForm.phone,
            }
          : undefined,
        landlord: agreement.snapshot.landlord,
        signDate: agreement.signedAt,
      },
      language,
    );
  }, [agreement, tenantForm, minStayInput, language]);

  const liveValues = useMemo(() => {
    if (!agreement) return {};
    const merged = { ...baseLiveValues, ...customValues };
    return agreement.snapshot.frozenValues
      ? { ...merged, ...agreement.snapshot.frozenValues }
      : merged;
  }, [agreement, baseLiveValues, customValues]);

  const usedClauseFields = useMemo(() => {
    if (!agreement) return [] as AgreementFieldKey[];
    const used = new Set<AgreementFieldKey>();
    const texts = [
      ...agreement.snapshot.clauses
        .filter((c) => c.enabled)
        .map((c) => `${c.title}\n${c.text}`),
      agreement.snapshot.signatureLine,
    ];
    for (const text of texts) {
      for (const part of renderAgreementParts(text, baseLiveValues)) {
        if (
          part.type === "field" &&
          editableClauseFieldKeys.includes(part.key)
        ) {
          used.add(part.key);
        }
      }
    }
    return editableClauseFieldKeys.filter((k) => used.has(k));
  }, [agreement, baseLiveValues]);

  const clauseBlanks = useMemo(() => {
    if (!agreement) return [];
    return findClauseBlanks(agreement.snapshot.clauses);
  }, [agreement]);

  const missingFields = useMemo(() => {
    if (!agreement) return [];
    return findMissingAgreementFields(agreement.snapshot, liveValues);
  }, [agreement, liveValues]);

  const contractMonths = agreement
    ? monthsBetween(agreement.startDate, agreement.endDate)
    : null;
  const minStayNum = Number(minStayInput) || agreement?.minStayMonths || 0;
  const stayTooShort =
    contractMonths !== null && minStayNum > 0 && contractMonths < minStayNum;

  const hasNewerVersion =
    !!agreement &&
    agreement.latestTemplateVersion !== null &&
    agreement.latestTemplateVersion > agreement.templateVersion;

  async function handleCreate() {
    setCreating(true);
    setError("");
    try {
      const created = await agreementsApi.createRecord(contractId);
      setAgreement(created);
      onRecordLoaded?.(created);
      const form = tenantToForm(created);
      setTenantForm(form);
      setSavedTenantJson(JSON.stringify(form));
      setMinStayInput(String(created.minStayMonths));
      setSavedMinStay(created.minStayMonths);
      onStatusChange?.();
    } catch {
      setError(t("cagCreateError"));
    } finally {
      setCreating(false);
    }
  }

  async function handleRefresh() {
    setConfirmRefresh(false);
    setError("");
    try {
      const updated = await agreementsApi.refreshRecord(contractId);
      setAgreement(updated);
      onRecordLoaded?.(updated);
      onStatusChange?.();
    } catch {
      setError(t("cagSaveError"));
    }
  }

  async function handleSaveAll() {
    if (!agreement || !editable || saving) return;
    setSaving(true);
    setError("");
    setJustSaved(false);
    try {
      let latest = agreement;
      if (tenantJson !== savedTenantJson) {
        const yearNum = tenantForm.year.trim()
          ? Number(tenantForm.year.trim())
          : null;
        if (
          yearNum === null ||
          (Number.isInteger(yearNum) && yearNum >= 1900 && yearNum <= 2100)
        ) {
          latest = await agreementsApi.updateTenant(contractId, {
            sex: tenantForm.sex,
            year: yearNum,
            occupation: tenantForm.occupation,
            nationalId: tenantForm.nationalId,
            homeAddress: tenantForm.homeAddress,
            ethnicity: tenantForm.ethnicity,
            phone: tenantForm.phone,
          });
          setSavedTenantJson(tenantJson);
        }
      }
      const nextMinStay = Number(minStayInput);
      const patch: {
        minStayMonths?: number;
        customValues?: Record<string, string>;
      } = {};
      if (
        Number.isInteger(nextMinStay) &&
        nextMinStay >= 1 &&
        nextMinStay <= 120 &&
        nextMinStay !== savedMinStay
      ) {
        patch.minStayMonths = nextMinStay;
      }
      if (customJson !== savedCustomJson) {
        patch.customValues = customValues;
      }
      if (Object.keys(patch).length > 0) {
        latest = await agreementsApi.updateRecord(contractId, patch);
        if (patch.minStayMonths !== undefined) {
          setSavedMinStay(patch.minStayMonths);
        }
        if (patch.customValues !== undefined) {
          setSavedCustomJson(customJson);
        }
      }
      setAgreement(latest);
      onRecordLoaded?.(latest);
      setJustSaved(true);
      window.setTimeout(() => setJustSaved(false), 2500);
    } catch {
      setError(t("cagSaveError"));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    setError("");
    try {
      await agreementsApi.removeRecord(contractId);
      setConfirmDelete(false);
      setAgreement(null);
      onRecordLoaded?.(null);
      onStatusChange?.();
    } catch {
      setError(t("cagDeleteError"));
    } finally {
      setDeleting(false);
    }
  }

  async function handleUploadFiles(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    setError("");
    try {
      let latest = agreement;
      for (const file of Array.from(files)) {
        const result = await agreementsApi.uploadFile(contractId, file);
        latest = result.agreement;
      }
      if (latest) {
        setAgreement(latest);
        onRecordLoaded?.(latest);
        onStatusChange?.();
      }
    } catch {
      setError(t("cagUploadError"));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  if (loading) {
    return (
      <div className="panel p-8 text-center text-sm text-secondary-text">
        {t("cagLoading")}
      </div>
    );
  }

  if (!agreement) {
    return (
      <section className="panel grid justify-items-center gap-4 p-10 text-center">
        {error && <Alert tone="error">{error}</Alert>}
        <h2 className="text-lg font-semibold khmer-safe">
          {t("cagEmptyTitle")}
        </h2>
        <p className="max-w-md text-sm text-secondary-text khmer-safe">
          {t("cagEmptyText")}
        </p>
        {canManage && (
          <Button
            className="btn-primary"
            disabled={creating}
            onClick={handleCreate}
          >
            {creating ? t("cagCreating") : t("cagCreateButton")}
          </Button>
        )}
      </section>
    );
  }

  const progressItem = (
    done: boolean,
    title: string,
    subtitle: string,
  ) => (
    <li className="flex items-start gap-3">
      {done ? (
        <CheckCircleIcon
          aria-hidden="true"
          className="mt-0.5 size-5 shrink-0 text-success"
        />
      ) : (
        <span
          aria-hidden="true"
          className="mt-0.5 size-5 shrink-0 rounded-full border-2 border-base-300"
        />
      )}
      <div className="min-w-0">
        <p className="text-sm font-medium khmer-safe">{title}</p>
        <p className="text-xs text-secondary-text khmer-safe">{subtitle}</p>
      </div>
    </li>
  );

  return (
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
      {/* Left: Live A4 agreement preview */}
      <div className="min-w-0 print-agreement-root">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="join border border-base-300 bg-base-100">
            <button
              type="button"
              className={`btn btn-sm join-item border-0 ${
                language === "km"
                  ? "bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200"
                  : "bg-transparent font-normal text-secondary-text"
              }`}
              onClick={() => onLanguageChange("km")}
            >
              ភាសាខ្មែរ
            </button>
            <button
              type="button"
              className={`btn btn-sm join-item border-0 ${
                language === "en"
                  ? "bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200"
                  : "bg-transparent font-normal text-secondary-text"
              }`}
              onClick={() => onLanguageChange("en")}
            >
              English
            </button>
          </div>
        </div>
        {error && (
          <div className="mb-3 print:hidden">
            <Alert tone="error">{error}</Alert>
          </div>
        )}
        <AgreementPreview
          snapshot={{
            ...agreement.snapshot,
            customValues,
            openingParagraph:
              !agreement.snapshot.openingParagraph.trim() ||
              (language === "en" &&
                agreement.snapshot.openingParagraph ===
                  defaultOpeningParagraphKm)
                ? language === "en"
                  ? defaultOpeningParagraphEn
                  : defaultOpeningParagraphKm
                : agreement.snapshot.openingParagraph,
            signatureLine:
              !agreement.snapshot.signatureLine.trim() ||
              (language === "en" &&
                agreement.snapshot.signatureLine === defaultSignatureLineKm)
                ? language === "en"
                  ? defaultSignatureLineEn
                  : defaultSignatureLineKm
                : agreement.snapshot.signatureLine,
          }}
          values={liveValues}
          mode="sample"
          language={language}
        />
      </div>

      {/* Right: Progress, Tenant details, Contract-only rules, Signed copy, Template version */}
      <aside className="grid min-w-0 gap-4 print:hidden">
        {/* Progress card */}
        <section className="panel grid gap-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold khmer-safe">
              {t("cagProgress")}
            </h2>
            {locked && (
              <Badge tone="success" className="gap-1">
                <LockClosedIcon aria-hidden="true" className="size-3.5" />
                {t("cagLocked")}
              </Badge>
            )}
          </div>
          <ul className="grid gap-3">
            {progressItem(
              missingFields.length === 0,
              t("cagStepDetails"),
              missingFields.length === 0
                ? t("cagStepDetailsDone")
                : t("cagStepDetailsMissing", { count: missingFields.length }),
            )}
            {progressItem(
              !!agreement.printedAt,
              t("cagStepPrinted"),
              t("cagStepPrintedHint"),
            )}
            {progressItem(
              agreement.signedFilePaths.length > 0,
              t("cagStepThumbprints"),
              t("cagStepThumbprintsHint"),
            )}
          </ul>
        </section>

        {/* Tenant details card */}
        <section className="panel grid gap-3 p-5">
          <div>
            <h2 className="text-base font-semibold khmer-safe">
              {t("cagTenantTitle")}
            </h2>
            <p className="text-xs text-secondary-text khmer-safe">
              {t("cagTenantSubtitle")}
            </p>
          </div>
          <label className="grid gap-1 text-sm">
            <span className="text-secondary-text">{t("agtSex")}</span>
            <Select
              value={tenantForm.sex}
              disabled={!editable}
              className={!tenantForm.sex && editable ? emptyInputClass : ""}
              onChange={(e) =>
                setTenantForm((p) => ({
                  ...p,
                  sex: e.target.value as AgreementGender | "",
                }))
              }
            >
              <option value="">—</option>
              <option value="male">{t("agtSexMale")}</option>
              <option value="female">{t("agtSexFemale")}</option>
              <option value="other">{t("agtSexOther")}</option>
            </Select>
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-secondary-text">{t("agtBirthYear")}</span>
            <Input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={tenantForm.year}
              disabled={!editable}
              className={!tenantForm.year && editable ? emptyInputClass : ""}
              onChange={(e) =>
                setTenantForm((p) => ({
                  ...p,
                  year: e.target.value.replace(/\D/g, "").slice(0, 4),
                }))
              }
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-secondary-text">{t("cagOccupation")}</span>
            <Input
              value={tenantForm.occupation}
              disabled={!editable}
              className={
                !tenantForm.occupation.trim() && editable ? emptyInputClass : ""
              }
              onChange={(e) =>
                setTenantForm((p) => ({ ...p, occupation: e.target.value }))
              }
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-secondary-text">{t("agtNationalId")}</span>
            <Input
              value={tenantForm.nationalId}
              disabled={!editable}
              className={
                !tenantForm.nationalId.trim() && editable ? emptyInputClass : ""
              }
              onChange={(e) =>
                setTenantForm((p) => ({ ...p, nationalId: e.target.value }))
              }
            />
          </label>
          <div className="grid gap-1.5 text-sm">
            <span className="text-secondary-text">{t("agtAddress")}</span>
            <CambodiaAddressInput
              value={tenantForm.homeAddress}
              disabled={!editable}
              highlightEmpty
              emptyClassName={emptyInputClass}
              onChange={(homeAddress) =>
                setTenantForm((p) => ({ ...p, homeAddress }))
              }
            />
          </div>
          <label className="grid gap-1 text-sm">
            <span className="text-secondary-text">{t("cagEthnicity")}</span>
            <Input
              value={tenantForm.ethnicity}
              disabled={!editable}
              className={
                !tenantForm.ethnicity.trim() && editable ? emptyInputClass : ""
              }
              onChange={(e) =>
                setTenantForm((p) => ({ ...p, ethnicity: e.target.value }))
              }
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-secondary-text">{t("agtPhone")}</span>
            <Input
              value={tenantForm.phone}
              disabled={!editable}
              className={
                !tenantForm.phone.trim() && editable ? emptyInputClass : ""
              }
              onChange={(e) =>
                setTenantForm((p) => ({ ...p, phone: e.target.value }))
              }
            />
          </label>
        </section>

        {/* This contract only card */}
        <section className="panel grid gap-3 p-5">
          <h2 className="text-base font-semibold khmer-safe">
            {t("cagContractOnly")}
          </h2>
          <label className="grid gap-1 text-sm">
            <span className="text-secondary-text">{t("cagMinStay")}</span>
            <Input
              type="number"
              min={1}
              max={120}
              value={minStayInput}
              disabled={!editable}
              onChange={(e) => setMinStayInput(e.target.value)}
            />
          </label>
          {stayTooShort && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-900 dark:border-amber-500/50 dark:bg-amber-500/15 dark:text-amber-100">
              {t("cagStayWarning", {
                months: contractMonths ?? 0,
                minStay: minStayNum,
              })}
            </div>
          )}
        </section>

        {/* Clause values card (dynamic from property billing settings & blank dots) */}
        {(usedClauseFields.length > 0 || clauseBlanks.length > 0) && (
          <section className="panel grid gap-3 p-5">
            <div>
              <h2 className="text-base font-semibold khmer-safe">
                {t("cagClauseValuesTitle")}
              </h2>
              <p className="text-xs text-secondary-text khmer-safe">
                {t("cagClauseValuesHint")}
              </p>
            </div>
            {usedClauseFields.map((key) => {
              const value =
                customValues[key] !== undefined
                  ? customValues[key]
                  : (baseLiveValues[key] ?? "");
              return (
                <label key={key} className="grid gap-1 text-sm">
                  <span className="text-secondary-text">
                    {t("cagField_" + key)}
                  </span>
                  <Input
                    value={value}
                    disabled={!editable}
                    className={!value.trim() && editable ? emptyInputClass : ""}
                    onChange={(e) =>
                      setCustomValues((prev) => ({
                        ...prev,
                        [key]: e.target.value,
                      }))
                    }
                  />
                </label>
              );
            })}
            {clauseBlanks.map((blank) => {
              const value = customValues[blank.key] ?? "";
              const context = `${blank.before ? `…${blank.before} ` : ""}______${blank.after ? ` ${blank.after}…` : ""}`;
              return (
                <label key={blank.key} className="grid gap-1 text-sm">
                  <span className="text-xs text-secondary-text khmer-safe">
                    {language === "en"
                      ? `Clause ${blank.clauseNumber}`
                      : `ប្រការ ${blank.clauseNumber}`}{" "}
                    · {context}
                  </span>
                  <Input
                    value={value}
                    disabled={!editable}
                    className={!value.trim() && editable ? emptyInputClass : ""}
                    onChange={(e) =>
                      setCustomValues((prev) => ({
                        ...prev,
                        [blank.key]: e.target.value,
                      }))
                    }
                  />
                </label>
              );
            })}
            {editable && (
              <div className="flex items-center justify-end gap-2 pt-1">
                {justSaved && (
                  <span className="text-xs font-medium text-success">
                    {t("cagSaved")}
                  </span>
                )}
                <Button
                  className="btn-primary btn-sm"
                  disabled={saving}
                  onClick={handleSaveAll}
                >
                  {saving ? t("cagSaving") : t("cagSave")}
                </Button>
              </div>
            )}
          </section>
        )}

        {/* Signed copy card */}
        <section className="panel grid gap-3 p-5">
          <div>
            <h2 className="text-base font-semibold khmer-safe">
              {t("cagSignedTitle")}
            </h2>
            <p className="text-xs text-secondary-text khmer-safe">
              {t("cagSignedSubtitle")}
            </p>
          </div>
          {agreement.signedFilePaths.length > 0 && (
            <ul className="grid gap-1.5 text-xs">
              {agreement.signedFilePaths.map((key, index) => (
                <li
                  key={key}
                  className="flex items-center justify-between gap-2 rounded border border-base-300 px-3 py-2"
                >
                  <span className="truncate">
                    {t("cagSignedFileLabel", { number: index + 1 })}
                  </span>
                  <a
                    className="link link-primary font-medium underline"
                    href={agreementsApi.fileUrl(contractId, key)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("conView")}
                  </a>
                </li>
              ))}
            </ul>
          )}
          {canManage && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,application/pdf"
                multiple
                className="hidden"
                onChange={(e) => handleUploadFiles(e.target.files)}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full items-center justify-center rounded-lg border-2 border-dashed border-base-300 px-4 py-6 text-sm font-medium text-primary-text transition-colors hover:border-primary hover:bg-base-200/50 disabled:opacity-60"
              >
                {uploading ? t("cagUploading") : t("cagUploadButton")}
              </button>
            </>
          )}
        </section>

        {/* Template version card */}
        <section className="panel grid gap-2 p-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-secondary-text">
              {t("cagTemplateVersion", { version: agreement.templateVersion })}
            </span>
            <Link
              className="link link-primary font-medium underline"
              href={`/${locale}/contracts/terms`}
            >
              {t("conTermsEdit")}
            </Link>
          </div>
          {hasNewerVersion && editable && (
            <Button
              className="btn-sm border-base-300 bg-base-100"
              onClick={() =>
                agreement.printedAt ? setConfirmRefresh(true) : handleRefresh()
              }
            >
              {t("cagUpdateVersion", {
                version: agreement.latestTemplateVersion ?? 0,
              })}
            </Button>
          )}
          {editable && (
            <Button
              className="btn-sm btn-ghost text-error"
              onClick={() => setConfirmDelete(true)}
            >
              {t("cagDelete")}
            </Button>
          )}
        </section>
      </aside>

      {confirmDelete && (
        <Modal
          title={t("cagDeleteTitle")}
          onClose={() => setConfirmDelete(false)}
        >
          <p className="text-sm text-secondary-text khmer-safe">
            {t("cagDeleteMessage")}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              className="border-base-300 bg-base-100"
              disabled={deleting}
              onClick={() => setConfirmDelete(false)}
            >
              {t("agtCancel")}
            </Button>
            <Button
              className="btn-error"
              disabled={deleting}
              onClick={handleDelete}
            >
              {t("cagDelete")}
            </Button>
          </div>
        </Modal>
      )}

      {confirmRefresh && (
        <Modal
          title={t("cagRefreshTitle")}
          onClose={() => setConfirmRefresh(false)}
        >
          <p className="text-sm text-secondary-text khmer-safe">
            {t("cagRefreshMessage", {
              version: agreement.latestTemplateVersion ?? 0,
            })}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              className="border-base-300 bg-base-100"
              onClick={() => setConfirmRefresh(false)}
            >
              {t("agtCancel")}
            </Button>
            <Button className="btn-primary" onClick={handleRefresh}>
              {t("cagUpdateVersion", {
                version: agreement.latestTemplateVersion ?? 0,
              })}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
