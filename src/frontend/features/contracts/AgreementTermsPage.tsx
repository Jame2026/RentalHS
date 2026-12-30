"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type {
  AgreementClause,
  AgreementGender,
  AgreementSnapshot,
  AgreementTemplateView,
} from "@/shared/types/agreement.types";
import {
  buildAgreementFieldValues,
  defaultClausesEn,
  defaultClausesKm,
  defaultOpeningParagraphEn,
  defaultOpeningParagraphKm,
  defaultSignatureLineEn,
  defaultSignatureLineKm,
  findUnknownAgreementFields,
  type AgreementLanguage,
} from "@/shared/utils/agreement-template";
import { toKhmerNumber } from "@/shared/utils/khmer-number";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { Select } from "@/frontend/components/ui/Select";
import {
  ArrowLeftIcon,
  ChevronDownIcon,
  ChevronUpIcon,
} from "@/frontend/lib/icons";
import { agreementsApi } from "./api/agreements.api";
import {
  AgreementPreview,
  type AgreementPreviewMode,
} from "./components/AgreementPreview";
import { CambodiaAddressInput } from "./components/CambodiaAddressInput";

const emptySnapshot: AgreementSnapshot = {
  landlord: {
    name: "",
    sex: "",
    year: null,
    id: "",
    phone: "",
    address: "",
  },
  rules: {
    dueDay: 5,
    lateFeePerDay: 2,
    cutoffDay: 15,
    defaultMinStayMonths: 6,
  },
  openingParagraph: defaultOpeningParagraphKm,
  clauses: defaultClausesKm,
  signatureLine: defaultSignatureLineKm,
};

function isPendingClauses(clauses: AgreementClause[]) {
  return (
    clauses.length === 0 ||
    clauses.every((c) => c.text.includes("UNREADABLE/PENDING"))
  );
}

function toSnapshot(view: AgreementTemplateView | null): AgreementSnapshot {
  if (!view) return structuredClone(emptySnapshot);
  return {
    landlord: { ...view.landlord },
    rules: { ...view.rules },
    openingParagraph: view.openingParagraph || defaultOpeningParagraphKm,
    clauses: isPendingClauses(view.clauses)
      ? defaultClausesKm.map((c) => ({ ...c }))
      : view.clauses.map((c) => ({ ...c })),
    signatureLine: view.signatureLine || defaultSignatureLineKm,
  };
}

export function AgreementTermsPage({
  initialDraft,
  initialPublished,
  canEdit,
}: {
  initialDraft: AgreementTemplateView | null;
  initialPublished: AgreementTemplateView | null;
  canEdit: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [published, setPublished] = useState<AgreementTemplateView | null>(
    initialPublished,
  );
  const [snapshot, setSnapshot] = useState<AgreementSnapshot>(() =>
    toSnapshot(initialDraft ?? initialPublished),
  );
  const [savedJson, setSavedJson] = useState(() =>
    JSON.stringify(toSnapshot(initialDraft ?? initialPublished)),
  );
  const [activeClauseId, setActiveClauseId] = useState<string | null>(
    () => (initialDraft ?? initialPublished)?.clauses[0]?.id ?? null,
  );
  const [previewMode, setPreviewMode] =
    useState<AgreementPreviewMode>("blank");
  const [previewLanguage, setPreviewLanguage] = useState<AgreementLanguage>(
    locale === "en" ? "en" : "km",
  );
  const [tenantInput, setTenantInput] = useState<{
    name: string;
    sex: AgreementGender | "";
    year: string;
    ethnicity: string;
    occupation: string;
    nationalId: string;
    phone: string;
    homeAddress: string;
  }>({
    name: "",
    sex: "",
    year: "",
    ethnicity: "",
    occupation: "",
    nationalId: "",
    phone: "",
    homeAddress: "",
  });
  const [roomInput, setRoomInput] = useState({
    room: "",
    propertyAddress: "",
  });
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [notice, setNotice] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  const currentJson = JSON.stringify(snapshot);
  const isDirty = currentJson !== savedJson;
  const publishedJson = useMemo(
    () => JSON.stringify(toSnapshot(published)),
    [published],
  );
  const hasUnpublishedChanges = currentJson !== publishedJson;
  const nextVersion = (published?.version ?? 0) + 1;

  // Warn before leaving the page with unsaved changes.
  useEffect(() => {
    if (!isDirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  // Validation: rules + unknown {field} tokens.
  const validation = useMemo(() => {
    const { dueDay, cutoffDay, lateFeePerDay, defaultMinStayMonths } =
      snapshot.rules;
    const ruleErrors: string[] = [];
    if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 28)
      ruleErrors.push(t("agtErrDueDay"));
    if (!Number.isInteger(cutoffDay) || cutoffDay < 1 || cutoffDay > 28)
      ruleErrors.push(t("agtErrCutoffDay"));
    else if (cutoffDay <= dueDay) ruleErrors.push(t("agtErrCutoffAfterDue"));
    if (!Number.isFinite(lateFeePerDay) || lateFeePerDay < 0)
      ruleErrors.push(t("agtErrLateFee"));
    if (!Number.isInteger(defaultMinStayMonths) || defaultMinStayMonths < 1)
      ruleErrors.push(t("agtErrMinStay"));

    const unknownByClause = new Map<string, string[]>();
    for (const clause of snapshot.clauses) {
      if (!clause.enabled) continue;
      const found = findUnknownAgreementFields(`${clause.title}\n${clause.text}`);
      if (found.length) unknownByClause.set(clause.id, found);
    }
    const otherUnknown = findUnknownAgreementFields(
      `${snapshot.openingParagraph}\n${snapshot.signatureLine}`,
    );
    const hasUnknown = unknownByClause.size > 0 || otherUnknown.length > 0;
    return {
      ruleErrors,
      unknownByClause,
      otherUnknown,
      canPublish: ruleErrors.length === 0 && !hasUnknown,
    };
  }, [snapshot, t]);

  // Autosave valid drafts smoothly after typing stops.
  useEffect(() => {
    if (!canEdit || !isDirty || validation.ruleErrors.length > 0) return;
    const timer = window.setTimeout(async () => {
      setSaving(true);
      try {
        await agreementsApi.saveDraft(snapshot);
        setSavedJson(JSON.stringify(snapshot));
      } catch {
        setNotice({ tone: "error", text: t("agtSaveError") });
      } finally {
        setSaving(false);
      }
    }, 700);
    return () => window.clearTimeout(timer);
  }, [canEdit, isDirty, snapshot, validation.ruleErrors.length, t]);

  const previewValues = useMemo(
    () =>
      buildAgreementFieldValues(
        {
          rent: "",
          deposit: "",
          startDate: "",
          minStayMonths: snapshot.rules.defaultMinStayMonths,
          dueDay: snapshot.rules.dueDay,
          lateFeePerDay: snapshot.rules.lateFeePerDay,
          cutoffDay: snapshot.rules.cutoffDay,
          room: roomInput.room,
          propertyAddress: roomInput.propertyAddress,
          tenant: {
            name: tenantInput.name,
            sex: tenantInput.sex,
            year: tenantInput.year.trim() ? Number(tenantInput.year.trim()) : null,
            ethnicity: tenantInput.ethnicity,
            occupation: tenantInput.occupation,
            nationalId: tenantInput.nationalId,
            homeAddress: tenantInput.homeAddress,
            phone: tenantInput.phone,
          },
          landlord: snapshot.landlord,
          signDate: "",
        },
        previewLanguage,
      ),
    [snapshot, previewLanguage, tenantInput, roomInput],
  );

  // Number only enabled clauses sequentially (Khmer or English digits).
  const clauseNumbers = useMemo(() => {
    const map = new Map<string, string>();
    let n = 0;
    for (const clause of snapshot.clauses) {
      if (!clause.enabled) continue;
      n += 1;
      map.set(
        clause.id,
        previewLanguage === "en" ? String(n) : toKhmerNumber(n),
      );
    }
    return map;
  }, [snapshot.clauses, previewLanguage]);

  const enabledCount = snapshot.clauses.filter((c) => c.enabled).length;

  function updateLandlord<K extends keyof AgreementSnapshot["landlord"]>(
    key: K,
    value: AgreementSnapshot["landlord"][K],
  ) {
    setNotice(null);
    setSnapshot((prev) => ({
      ...prev,
      landlord: { ...prev.landlord, [key]: value },
    }));
  }

  function updateRule<K extends keyof AgreementSnapshot["rules"]>(
    key: K,
    raw: string,
  ) {
    setNotice(null);
    const num = raw === "" ? 0 : Number(raw);
    setSnapshot((prev) => ({
      ...prev,
      rules: { ...prev.rules, [key]: Number.isNaN(num) ? 0 : num },
    }));
  }

  function updateClause(
    id: string,
    patch: Partial<Pick<AgreementClause, "title" | "text" | "enabled">>,
  ) {
    setNotice(null);
    setSnapshot((prev) => ({
      ...prev,
      clauses: prev.clauses.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  }

  function moveClause(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= snapshot.clauses.length) return;
    setNotice(null);
    setSnapshot((prev) => {
      const next = [...prev.clauses];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return { ...prev, clauses: next };
    });
  }

  function addClause() {
    const id = `clause-${Date.now()}`;
    setNotice(null);
    setSnapshot((prev) => ({
      ...prev,
      clauses: [
        ...prev.clauses,
        { id, title: "", text: "", enabled: true },
      ],
    }));
    setActiveClauseId(id);
  }

  async function handlePublish() {
    if (!canEdit || !validation.canPublish) return;
    setPublishing(true);
    setNotice(null);
    try {
      await agreementsApi.saveDraft(snapshot);
      setSavedJson(JSON.stringify(snapshot));
      const next = await agreementsApi.publish();
      setPublished(next);
      setNotice({
        tone: "success",
        text: t("agtPublished", { version: next.version ?? nextVersion }),
      });
    } catch {
      setNotice({ tone: "error", text: t("agtPublishError") });
    } finally {
      setPublishing(false);
    }
  }

  async function handleDiscardConfirm() {
    setConfirmDiscard(false);
    const live = toSnapshot(published);
    setSnapshot(live);
    setNotice(null);
    try {
      await agreementsApi.saveDraft(live);
      setSavedJson(JSON.stringify(live));
      setNotice({ tone: "success", text: t("agtDiscarded") });
    } catch {
      setNotice({ tone: "error", text: t("agtSaveError") });
    }
  }

  const previewSnapshot = useMemo<AgreementSnapshot>(() => {
    const isEn = previewLanguage === "en";
    const useDefaultOpening =
      !snapshot.openingParagraph.trim() ||
      (isEn && snapshot.openingParagraph === defaultOpeningParagraphKm);
    const useDefaultSignature =
      !snapshot.signatureLine.trim() ||
      (isEn && snapshot.signatureLine === defaultSignatureLineKm);
    const clauses = isEn
      ? snapshot.clauses.map((c) => {
          const matchKm = defaultClausesKm.find((d) => d.id === c.id);
          const matchEn = defaultClausesEn.find((d) => d.id === c.id);
          return matchKm && matchEn && c.text === matchKm.text
            ? { ...c, title: matchEn.title, text: matchEn.text }
            : c;
        })
      : snapshot.clauses;
    return {
      ...snapshot,
      openingParagraph: useDefaultOpening
        ? isEn
          ? defaultOpeningParagraphEn
          : defaultOpeningParagraphKm
        : snapshot.openingParagraph,
      signatureLine: useDefaultSignature
        ? isEn
          ? defaultSignatureLineEn
          : defaultSignatureLineKm
        : snapshot.signatureLine,
      clauses,
    };
  }, [snapshot, previewLanguage]);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <Link
            className="link inline-flex min-h-8 items-center gap-1 text-sm text-primary-text no-underline hover:underline khmer-safe"
            href={`/${locale}/contracts`}
          >
            <ArrowLeftIcon aria-hidden="true" className="size-4" />
            {t("contracts")}
          </Link>
          <h1 className="text-2xl font-semibold khmer-safe">{t("agtTitle")}</h1>
          <p className="mt-1 text-sm text-secondary-text khmer-safe">
            {published?.version
              ? hasUnpublishedChanges
                ? t("agtUnpublishedSubtitle", { version: published.version })
                : t("agtLiveSubtitle", { version: published.version })
              : t("agtNoLiveSubtitle")}
            {saving ? ` · ${t("agtSaving")}` : isDirty ? ` · ${t("agtUnsaved")}` : ""}
          </p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <Button
              className="border-base-300 bg-base-100"
              disabled={!hasUnpublishedChanges || publishing}
              onClick={() => setConfirmDiscard(true)}
            >
              {t("agtDiscard")}
            </Button>
            <Button
              className="btn-primary"
              disabled={!validation.canPublish || publishing || saving}
              onClick={handlePublish}
            >
              {publishing
                ? t("agtPublishing")
                : t("agtPublish", { version: nextVersion })}
            </Button>
          </div>
        )}
      </div>

      {!canEdit && <Alert tone="info">{t("agtReadOnly")}</Alert>}
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      {validation.ruleErrors.length > 0 && (
        <Alert tone="error">{validation.ruleErrors.join(" ")}</Alert>
      )}
      {validation.otherUnknown.length > 0 && (
        <Alert tone="error">
          {t("agtErrUnknownFields", {
            fields: validation.otherUnknown.map((f) => `{${f}}`).join(", "),
          })}
        </Alert>
      )}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
        {/* Left side: Editor cards */}
        <div className="grid min-w-0 gap-5">
          {/* Landlord card */}
          <section className="panel grid gap-4 p-5">
            <div>
              <h2 className="text-base font-semibold khmer-safe">
                {t("agtLandlordTitle")}
              </h2>
              <p className="text-xs text-secondary-text khmer-safe">
                {t("agtLandlordSubtitle")}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm">
                <span className="text-secondary-text">{t("agtFullName")}</span>
                <Input
                  value={snapshot.landlord.name}
                  disabled={!canEdit}
                  onChange={(e) => updateLandlord("name", e.target.value)}
                />
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-secondary-text">{t("agtSex")}</span>
                <Select
                  value={snapshot.landlord.sex}
                  disabled={!canEdit}
                  onChange={(e) =>
                    updateLandlord("sex", e.target.value as AgreementGender | "")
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
                  value={snapshot.landlord.year ?? ""}
                  disabled={!canEdit}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
                    updateLandlord(
                      "year",
                      digits === "" ? null : Number(digits),
                    );
                  }}
                />
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-secondary-text">{t("agtNationalId")}</span>
                <Input
                  value={snapshot.landlord.id}
                  disabled={!canEdit}
                  onChange={(e) => updateLandlord("id", e.target.value)}
                />
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-secondary-text">{t("agtPhone")}</span>
                <Input
                  value={snapshot.landlord.phone}
                  disabled={!canEdit}
                  onChange={(e) => updateLandlord("phone", e.target.value)}
                />
              </label>
              <div className="grid gap-1.5 text-sm sm:col-span-2">
                <span className="text-secondary-text">{t("agtAddress")}</span>
                <CambodiaAddressInput
                  value={snapshot.landlord.address}
                  disabled={!canEdit}
                  onChange={(address) => updateLandlord("address", address)}
                />
              </div>
            </div>
          </section>

          {/* Tenant (Party B) preview input card */}
          <section className="panel grid gap-4 p-5">
            <div>
              <h2 className="text-base font-semibold khmer-safe">
                {t("cagTenantTitle")}
              </h2>
              <p className="text-xs text-secondary-text khmer-safe">
                {t("cagTenantSubtitle")}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm">
                <span className="text-secondary-text">{t("agtFullName")}</span>
                <Input
                  value={tenantInput.name}
                  onChange={(e) =>
                    setTenantInput((prev) => ({
                      ...prev,
                      name: e.target.value,
                    }))
                  }
                />
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-secondary-text">{t("agtSex")}</span>
                <Select
                  value={tenantInput.sex}
                  onChange={(e) =>
                    setTenantInput((prev) => ({
                      ...prev,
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
                  value={tenantInput.year}
                  onChange={(e) =>
                    setTenantInput((prev) => ({
                      ...prev,
                      year: e.target.value.replace(/\D/g, "").slice(0, 4),
                    }))
                  }
                />
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-secondary-text">{t("cagEthnicity")}</span>
                <Input
                  value={tenantInput.ethnicity}
                  onChange={(e) =>
                    setTenantInput((prev) => ({
                      ...prev,
                      ethnicity: e.target.value,
                    }))
                  }
                />
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-secondary-text">{t("cagOccupation")}</span>
                <Input
                  value={tenantInput.occupation}
                  onChange={(e) =>
                    setTenantInput((prev) => ({
                      ...prev,
                      occupation: e.target.value,
                    }))
                  }
                />
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-secondary-text">{t("agtNationalId")}</span>
                <Input
                  value={tenantInput.nationalId}
                  onChange={(e) =>
                    setTenantInput((prev) => ({
                      ...prev,
                      nationalId: e.target.value,
                    }))
                  }
                />
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-secondary-text">{t("agtPhone")}</span>
                <Input
                  value={tenantInput.phone}
                  onChange={(e) =>
                    setTenantInput((prev) => ({
                      ...prev,
                      phone: e.target.value,
                    }))
                  }
                />
              </label>
              <div className="grid gap-1.5 text-sm sm:col-span-2">
                <span className="text-secondary-text">{t("agtAddress")}</span>
                <CambodiaAddressInput
                  value={tenantInput.homeAddress}
                  onChange={(homeAddress) =>
                    setTenantInput((prev) => ({ ...prev, homeAddress }))
                  }
                />
              </div>
            </div>
          </section>

          {/* Room & property address preview card */}
          <section className="panel grid gap-4 p-5">
            <div>
              <h2 className="text-base font-semibold khmer-safe">
                {t("agtRoomTitle")}
              </h2>
              <p className="text-xs text-secondary-text khmer-safe">
                {t("agtRoomSubtitle")}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm">
                <span className="text-secondary-text">{t("agtRoomNumber")}</span>
                <Input
                  value={roomInput.room}
                  placeholder="CR-001"
                  onChange={(e) =>
                    setRoomInput((prev) => ({ ...prev, room: e.target.value }))
                  }
                />
              </label>
              <div className="grid gap-1.5 text-sm sm:col-span-2">
                <span className="text-secondary-text">
                  {t("agtPropertyAddress")}
                </span>
                <CambodiaAddressInput
                  value={roomInput.propertyAddress}
                  onChange={(propertyAddress) =>
                    setRoomInput((prev) => ({ ...prev, propertyAddress }))
                  }
                />
              </div>
            </div>
          </section>

          {/* Rent rules card */}
          <section className="panel grid gap-4 p-5">
            <div>
              <h2 className="text-base font-semibold khmer-safe">
                {t("agtRulesTitle")}
              </h2>
              <p className="text-xs text-secondary-text khmer-safe">
                {t("agtRulesSubtitle")}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm">
                <span className="text-secondary-text">{t("agtDueDay")}</span>
                <Input
                  type="number"
                  min={1}
                  max={28}
                  value={snapshot.rules.dueDay}
                  disabled={!canEdit}
                  onChange={(e) => updateRule("dueDay", e.target.value)}
                />
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-secondary-text">{t("agtLateFee")}</span>
                <Input
                  type="number"
                  min={0}
                  step="0.5"
                  value={snapshot.rules.lateFeePerDay}
                  disabled={!canEdit}
                  onChange={(e) => updateRule("lateFeePerDay", e.target.value)}
                />
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-secondary-text">{t("agtCutoffDay")}</span>
                <Input
                  type="number"
                  min={1}
                  max={28}
                  value={snapshot.rules.cutoffDay}
                  disabled={!canEdit}
                  onChange={(e) => updateRule("cutoffDay", e.target.value)}
                />
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-secondary-text">{t("agtMinStay")}</span>
                <Input
                  type="number"
                  min={1}
                  max={120}
                  value={snapshot.rules.defaultMinStayMonths}
                  disabled={!canEdit}
                  onChange={(e) =>
                    updateRule("defaultMinStayMonths", e.target.value)
                  }
                />
              </label>
            </div>
          </section>

          {/* Clauses card */}
          <section className="panel overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 p-5 pb-4">
              <div>
                <h2 className="text-base font-semibold khmer-safe">
                  {t("agtClausesTitle")}
                </h2>
                <p className="text-xs text-secondary-text khmer-safe">
                  {t("agtClausesSubtitle", {
                    enabled: enabledCount,
                    total: snapshot.clauses.length,
                  })}
                </p>
              </div>
              {canEdit && (
                <Button
                  className="border-base-300 bg-base-100"
                  onClick={addClause}
                >
                  {t("agtAddClause")}
                </Button>
              )}
            </div>

            <div className="divide-y divide-base-300 border-t border-base-300">
              {snapshot.clauses.map((clause, index) => {
                const isOpen = activeClauseId === clause.id;
                const num = clauseNumbers.get(clause.id);
                const unknownFields = validation.unknownByClause.get(clause.id);
                return (
                  <div
                    key={clause.id}
                    className={clause.enabled ? "" : "opacity-65"}
                  >
                    <div className="flex items-center gap-2 px-4 py-3">
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        onClick={() =>
                          setActiveClauseId(isOpen ? null : clause.id)
                        }
                      >
                        <span className="w-6 shrink-0 font-semibold text-primary-text">
                          {num ?? "—"}
                        </span>
                        <span className="truncate text-sm font-medium khmer-safe">
                          {clause.title || t("agtUntitledClause")}
                        </span>
                      </button>
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            className="btn btn-ghost btn-xs btn-square"
                            aria-label={t("agtMoveUp")}
                            disabled={index === 0}
                            onClick={() => moveClause(index, -1)}
                          >
                            <ChevronUpIcon aria-hidden="true" className="size-4" />
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-xs btn-square"
                            aria-label={t("agtMoveDown")}
                            disabled={index === snapshot.clauses.length - 1}
                            onClick={() => moveClause(index, 1)}
                          >
                            <ChevronDownIcon
                              aria-hidden="true"
                              className="size-4"
                            />
                          </button>
                          <input
                            type="checkbox"
                            className="toggle toggle-primary toggle-sm"
                            aria-label={t("agtToggleClause")}
                            checked={clause.enabled}
                            onChange={(e) =>
                              updateClause(clause.id, {
                                enabled: e.target.checked,
                              })
                            }
                          />
                        </>
                      )}
                    </div>

                    {isOpen && (
                      <div className="grid gap-3 border-t border-base-300 bg-base-200/40 px-4 py-4">
                        <label className="grid gap-1 text-sm">
                          <span className="text-secondary-text">
                            {t("agtClauseName")}
                          </span>
                          <Input
                            value={clause.title}
                            disabled={!canEdit}
                            onChange={(e) =>
                              updateClause(clause.id, { title: e.target.value })
                            }
                          />
                        </label>
                        <label className="grid gap-1 text-sm">
                          <span className="text-secondary-text">
                            {t("agtPrintedText")}
                          </span>
                          <textarea
                            rows={6}
                            disabled={!canEdit}
                            className="textarea textarea-bordered w-full bg-base-100 text-sm leading-relaxed khmer-safe"
                            value={clause.text}
                            onChange={(e) =>
                              updateClause(clause.id, { text: e.target.value })
                            }
                          />
                        </label>
                        {unknownFields && (
                          <p className="text-xs font-medium text-error">
                            {t("agtErrUnknownFields", {
                              fields: unknownFields
                                .map((f) => `{${f}}`)
                                .join(", "),
                            })}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right side: Live A4 preview */}
        <section className="grid min-w-0 gap-3 xl:sticky xl:top-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-secondary-text">
              {t("agtPreviewTitle")}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="join border border-base-300 bg-base-100">
                <button
                  type="button"
                  className={`btn btn-sm join-item border-0 ${
                    previewLanguage === "km"
                      ? "bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200"
                      : "bg-transparent font-normal text-secondary-text"
                  }`}
                  onClick={() => setPreviewLanguage("km")}
                >
                  ភាសាខ្មែរ
                </button>
                <button
                  type="button"
                  className={`btn btn-sm join-item border-0 ${
                    previewLanguage === "en"
                      ? "bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200"
                      : "bg-transparent font-normal text-secondary-text"
                  }`}
                  onClick={() => setPreviewLanguage("en")}
                >
                  English
                </button>
              </div>
              <div className="join border border-base-300 bg-base-100">
                <button
                  type="button"
                  className={`btn btn-sm join-item border-0 ${
                    previewMode === "sample"
                      ? "bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200"
                      : "bg-transparent font-normal text-secondary-text"
                  }`}
                  onClick={() => setPreviewMode("sample")}
                >
                  {t("agtPreviewSample")}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm join-item border-0 ${
                    previewMode === "blank"
                      ? "bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200"
                      : "bg-transparent font-normal text-secondary-text"
                  }`}
                  onClick={() => setPreviewMode("blank")}
                >
                  {t("agtPreviewBlank")}
                </button>
              </div>
            </div>
          </div>

          <AgreementPreview
            snapshot={previewSnapshot}
            values={previewValues}
            mode={previewMode}
            language={previewLanguage}
            activeClauseId={activeClauseId}
          />
        </section>
      </div>

      {confirmDiscard && (
        <Modal
          title={t("agtDiscardTitle")}
          onClose={() => setConfirmDiscard(false)}
        >
          <p className="text-sm text-secondary-text khmer-safe">
            {t("agtDiscardMessage")}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              className="border-base-300 bg-base-100"
              onClick={() => setConfirmDiscard(false)}
            >
              {t("agtCancel")}
            </Button>
            <Button className="btn-error" onClick={handleDiscardConfirm}>
              {t("agtDiscard")}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
