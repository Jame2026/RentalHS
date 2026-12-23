"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Modal } from "@/frontend/components/ui/Modal";
import { Alert } from "@/frontend/components/ui/Alert";
import { CheckIcon, LockClosedIcon, PlusIcon } from "@/frontend/lib/icons";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Badge } from "@/frontend/components/ui/Badge";
import { Button } from "@/frontend/components/ui/Button";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { BackLink } from "./BackLink";
import { settingsFields } from "@/shared/schemas/property-settings";
import { stockFields, assetFields } from "@/shared/schemas/inventory-forms";
import { roomFormFields, roomFormSections } from "@/shared/schemas/room-forms";
import type { PropertyTemplate } from "@/shared/schemas/form-templates";
import { sections as propertySections } from "./propertySettingsLabels";
import {
  formName,
  formsSchemaFor,
  usePropertyForms,
  useSaveForms,
  type FormKind,
} from "./usePropertyForms";

const inventoryText = {
  title: "invSettings",
  help: "invFormsHelp",
  fieldHelp: "invFieldsHelp",
  confirm: "invDeleteTemplate",
};
const kinds = {
  stock: {
    ...inventoryText,
    fields: stockFields,
    sections: { 1: "invBasic", 2: "invStockCost", 3: "invAdditional" },
  },
  asset: {
    ...inventoryText,
    fields: assetFields,
    sections: { 1: "invBasic", 2: "assetDetailsOptional", 3: "invMaintenance" },
  },
  property: {
    fields: settingsFields,
    sections: propertySections,
    title: "propFormTitle",
    help: "propFormHelp",
    fieldHelp: "propFieldHelp",
    confirm: "propConfirmForm",
  },
  room: {
    fields: roomFormFields,
    sections: roomFormSections,
    title: "roomFormTitle",
    help: "roomFormHelp",
    fieldHelp: "roomFieldHelp",
    confirm: "roomConfirmForm",
  },
};

export function PropertyFormsManager({
  tabs,
  kind = "property",
  onUse,
  useDisabled,
  settingsHref,
}: {
  tabs?: React.ReactNode;
  kind?: FormKind;
  onUse: (form: PropertyTemplate) => void;
  /** Explains why Use form is unavailable, such as no property to add rooms to. */
  useDisabled?: string;
  settingsHref: string;
}) {
  const t = useTranslations();
  const { data, isError } = usePropertyForms(kind);
  const save = useSaveForms(kind);
  const { fields, sections, ...text } = kinds[kind];
  const [draft, setDraft] = useState<PropertyTemplate>();
  const [removing, setRemoving] = useState<PropertyTemplate>();
  const [invalid, setInvalid] = useState(false);
  const title = (form: PropertyTemplate) =>
    formName(form, t("propStandardForm"));
  const close = () => {
    if (!save.isPending) {
      setDraft(undefined);
      setRemoving(undefined);
      setInvalid(false);
      save.reset();
    }
  };
  if (isError) return <Alert>{t("propLoadError")}</Alert>;
  if (!data) return <span className="loading loading-spinner" />;
  const { forms, version } = data;
  const editing = forms.some((f) => f.id === draft?.id);
  function persist(next: PropertyTemplate[]) {
    const parsed = formsSchemaFor(kind).safeParse({ forms: next, version });
    if (
      !parsed.success ||
      new Set(next.map((f) => title(f).trim().toLowerCase())).size !==
        next.length
    ) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    save.mutate(parsed.data, {
      onSuccess: () => {
        setDraft(undefined);
        setRemoving(undefined);
      },
    });
  }
  const error = save.error && (
    <Alert>
      {t(
        save.error.message === "HTTP 409"
          ? "propFormConflict"
          : "conErrorFailed",
      )}
    </Alert>
  );
  const busy = save.isPending;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <BackLink href={settingsHref} label="settings" />
      <PageHeader
        title={t(text.title)}
        subtitle={<span className="khmer-safe">{t(text.help)}</span>}
        actions={
          <>
            <Button
              className="btn-primary"
              disabled={busy || forms.length >= 100}
              onClick={() =>
                setDraft({
                  id: crypto.randomUUID(),
                  enabled: true,
                  name: "",
                  hidden: [],
                })
              }
            >
              <PlusIcon aria-hidden="true" className="size-4" />
              {t("propCreateForm")}
            </Button>
          </>
        }
      />
      {tabs}
      {data.sample && <Alert tone="info">{t("propDemoForms")}</Alert>}
      {!draft && !removing && error}
      {!forms.some((f) => f.enabled) && (
        <Alert tone="info">{t("propNoForms")}</Alert>
      )}
      {useDisabled && <Alert tone="info">{useDisabled}</Alert>}
      <section className="panel min-w-0 overflow-hidden">
        {!forms.length ? (
          <EmptyState>{t("propNoForms")}</EmptyState>
        ) : (
          <ul className="divide-y divide-base-300">
            {forms.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-auto basis-64 break-words">
                  <p className="font-semibold text-primary-text khmer-safe">
                    {title(f)}
                  </p>
                  <p className="text-sm text-secondary-text">
                    {t("propFormCount", {
                      count: fields.length - f.hidden.length,
                    })}
                  </p>
                </div>
                <Badge tone={f.enabled ? "success" : "neutral"}>
                  {t(f.enabled ? "propFormOn" : "propFormOff")}
                </Badge>
                <div className="flex flex-wrap gap-2">
                  {f.enabled && (
                    <button
                      className="btn btn-sm border-base-300 bg-base-100"
                      disabled={busy || !!useDisabled}
                      title={useDisabled}
                      onClick={() => onUse(f)}
                    >
                      {t("propUseForm")}
                    </button>
                  )}
                  <button
                    className="btn btn-sm btn-ghost"
                    disabled={busy}
                    onClick={() => setDraft(f)}
                  >
                    {t("propEditForm")}
                  </button>
                  <button
                    className="btn btn-sm btn-ghost"
                    disabled={busy}
                    onClick={() =>
                      persist(
                        forms.map((item) =>
                          item.id === f.id
                            ? { ...f, enabled: !f.enabled }
                            : item,
                        ),
                      )
                    }
                  >
                    {t(f.enabled ? "propDisableForm" : "propEnableForm")}
                  </button>
                  <button
                    className="btn btn-sm btn-ghost text-error-text"
                    disabled={busy}
                    onClick={() => setRemoving(f)}
                  >
                    {t("propDeleteForm")}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {draft && (
        <Modal
          title={t(editing ? "propEditForm" : "propCreateForm")}
          onClose={close}
          className="max-w-3xl"
        >
          <form
            className="grid min-w-0 gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy)
                persist(
                  editing
                    ? forms.map((f) => (f.id === draft.id ? draft : f))
                    : [...forms, draft],
                );
            }}
          >
            <label className="grid gap-1">
              {t("propTemplateName")}
              <input
                className="input w-full"
                required
                maxLength={80}
                value={title(draft)}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </label>
            <label className="flex items-center gap-2">
              <input
                className="toggle toggle-primary"
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) =>
                  setDraft({ ...draft, enabled: e.target.checked })
                }
              />
              {t("propFormOn")}
            </label>
            <p className="text-secondary-text">{t(text.fieldHelp)}</p>
            {Object.entries(sections).map(([n, section]) => (
              <fieldset
                key={n}
                className="grid gap-3 rounded-lg border border-base-300 p-3 sm:grid-cols-2"
              >
                <legend className="px-2 font-semibold">{t(section)}</legend>
                {fields
                  .filter((f) => f.section === Number(n))
                  .map((f) => (
                    <label
                      key={f.key}
                      className={
                        "flex items-center gap-2 khmer-safe " +
                        (f.required ? "text-secondary-text" : "cursor-pointer")
                      }
                    >
                      <input
                        className="peer sr-only"
                        type="checkbox"
                        disabled={f.required}
                        checked={!draft.hidden.includes(f.key)}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            hidden: e.target.checked
                              ? draft.hidden.filter((k) => k !== f.key)
                              : [...draft.hidden, f.key],
                          })
                        }
                      />
                      {f.required ? (
                        <LockClosedIcon
                          aria-hidden="true"
                          className="size-5 shrink-0 p-0.5"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="grid size-5 shrink-0 place-items-center rounded border border-base-300 text-transparent peer-checked:border-primary peer-checked:text-primary-text peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary"
                        >
                          <CheckIcon className="size-3.5 stroke-2" />
                        </span>
                      )}
                      {t(f.labelKey)}
                    </label>
                  ))}
              </fieldset>
            ))}
            <div className="sticky bottom-0 grid gap-2 bg-base-100 py-2">
              {invalid && <Alert>{t("propInvalidForm")}</Alert>}
              {error}
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={close}
                >
                  {t("cancel")}
                </button>
                <button className="btn btn-primary" disabled={busy}>
                  {t("propSaveForm")}
                </button>
              </div>
            </div>
          </form>
        </Modal>
      )}
      {removing && (
        <Modal title={t("propDeleteForm")} onClose={close}>
          <p className="wrap-anywhere">
            {t(text.confirm, { name: title(removing) })}
          </p>
          {error}
          <div className="flex flex-wrap justify-end gap-2">
            <button className="btn" disabled={busy} onClick={close}>
              {t("cancel")}
            </button>
            <button
              className="btn btn-error"
              disabled={busy}
              onClick={() => persist(forms.filter((f) => f.id !== removing.id))}
            >
              {t("propDeleteForm")}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
