"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { Select } from "@/frontend/components/ui/Select";
import {
  invoiceSettingsSchema,
  invoiceTemplateSchema,
  newInvoiceTemplate,
  purposes,
  type InvoicePurpose,
  type InvoiceSettings,
  type InvoiceTemplate,
} from "@/shared/schemas/invoice-settings";
import { InvoicePreview } from "./InvoicePreview";
import { TemplateFields } from "./TemplateFields";

type Props = { properties: { id: string; name: string }[]; sample: boolean };
type Status =
  | "loading"
  | "loadError"
  | "ready"
  | "saving"
  | "saved"
  | "saveError"
  | "invalid"
  | "conflict";

const purposeLabels = {
  monthly: "invTplMonthly",
  final: "invTplFinal",
  deposit: "invTplDeposit",
  utilities: "invTplUtilities",
  custom: "invTplCustom",
} as const;
const templateKeys = invoiceTemplateSchema.keyof().options;
const label = "grid min-w-0 gap-1.5 font-medium";
const select = "w-full min-w-0 font-normal";

function makeDefault(templates: InvoiceTemplate[], target: InvoiceTemplate) {
  return templates.map((item) =>
    item.purpose === target.purpose
      ? { ...item, isDefault: item.id === target.id }
      : item,
  );
}

export function InvoiceSettingsEditor({ properties, sample }: Props) {
  const t = useTranslations();
  const [selected, setSelected] = useState(properties[0]?.id);
  const property =
    properties.find((item) => item.id === selected) ?? properties[0];
  if (!property) return <Alert tone="info">{t("invTplNoProperties")}</Alert>;

  return (
    <PropertyEditor
      key={property.id}
      propertyId={property.id}
      properties={properties}
      sample={sample}
      onSwitch={setSelected}
    />
  );
}

function PropertyEditor({
  propertyId,
  properties,
  sample,
  onSwitch,
}: Props & { propertyId: string; onSwitch: (id: string) => void }) {
  const t = useTranslations();
  const url = `/api/v1/invoice-settings/${encodeURIComponent(propertyId)}`;
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState<Status>("loading");
  const [saved, setSaved] = useState<InvoiceSettings>();
  const [templates, setTemplates] = useState<InvoiceTemplate[]>([]);
  const [selected, setSelected] = useState("");
  const [purpose, setPurpose] = useState<InvoicePurpose>("monthly");
  const active = templates.find((item) => item.id === selected) ?? templates[0];
  const busy = status === "saving" || status === "loading";
  const needsReload = status === "conflict" || status === "loadError";
  const full = templates.length >= 15;
  const unnamed = templates.findIndex((item) => !item.name.trim());
  // Compare flat fields rather than serializing every embedded image on each edit.
  const dirty =
    saved &&
    (templates.length !== saved.templates.length ||
      templates.some((item, i) =>
        templateKeys.some((key) => item[key] !== saved.templates[i][key]),
      ));
  const discardPrompt = t("invTplConfirmDiscard");

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const response = await fetch(url, { signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const settings = invoiceSettingsSchema.parse(await response.json());
        if (signal.aborted) return;
        setSaved(settings);
        setTemplates(settings.templates);
        setStatus("ready");
      } catch {
        if (!signal.aborted) setStatus("loadError");
      }
    }
    void load();
    return () => controller.abort();
  }, [url, revision]);

  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    // App Router links can leave the page without firing beforeunload.
    function guardLink(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link =
        event.target instanceof Element &&
        event.target.closest<HTMLAnchorElement>("a[href]");
      if (
        !link ||
        link.hasAttribute("download") ||
        (link.target && link.target !== "_self") ||
        link.origin !== location.origin ||
        link.pathname === location.pathname
      )
        return;
      if (!window.confirm(discardPrompt)) event.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", guardLink, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", guardLink, true);
    };
  }, [dirty, discardPrompt]);

  function reload() {
    if (dirty && !window.confirm(discardPrompt)) return;
    setStatus("loading");
    setRevision((value) => value + 1);
  }

  function edit(next: InvoiceTemplate[], id = active.id) {
    if (busy) return;
    setTemplates(next);
    setSelected(id);
    if (!needsReload) setStatus("ready");
  }

  function add(source?: InvoiceTemplate) {
    if (full) return;
    const id = crypto.randomUUID();
    const group = templates.filter((item) => item.purpose === purpose);
    const name = t(purposeLabels[purpose]);
    const next = source
      ? {
          ...source,
          id,
          isDefault: false,
          name: t("invTplCopy", { name: source.name }).slice(0, 64),
        }
      : {
          ...newInvoiceTemplate(
            purpose,
            id,
            group.length ? `${name} ${group.length + 1}` : name,
          ),
          isDefault: !group.length,
        };
    edit([...templates, next], id);
  }

  function remove() {
    if (
      templates.length === 1 ||
      !window.confirm(
        t("invTplConfirmDelete", {
          name: active.name.trim() || t("invTplUntitled"),
        }),
      )
    )
      return;
    const rest = templates.filter((item) => item.id !== active.id);
    const sibling = rest.find((item) => item.purpose === active.purpose);
    edit(
      active.isDefault && sibling ? makeDefault(rest, sibling) : rest,
      (sibling ?? rest[0]).id,
    );
  }

  async function save() {
    if (sample || busy || needsReload || !dirty || !saved) return;
    const input = invoiceSettingsSchema.safeParse({
      version: saved.version,
      templates,
    });
    if (!input.success) {
      const index = input.error.issues[0].path[1];
      if (typeof index === "number" && templates[index])
        setSelected(templates[index].id);
      return setStatus("invalid");
    }
    setStatus("saving");
    try {
      const response = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input.data),
      });
      if (response.status === 409) return setStatus("conflict");
      if (response.status === 400 || response.status === 422)
        return setStatus("invalid");
      if (!response.ok) throw new Error();
      const settings = invoiceSettingsSchema.parse(await response.json());
      setSaved(settings);
      setTemplates(settings.templates);
      setStatus("saved");
    } catch {
      setStatus("saveError");
    }
  }

  return (
    <div className="grid min-w-0 gap-4">
      {sample && <Alert tone="info">{t("invTplDemo")}</Alert>}
      <div className="panel grid min-w-0 gap-4 p-4">
        <div className="grid min-w-0 items-end gap-3 md:grid-cols-2">
          <label className={label}>
            {t("invTplProperty")}
            <Select
              className={select}
              value={propertyId}
              disabled={status === "saving"}
              onChange={(event) => {
                if (!dirty || window.confirm(discardPrompt))
                  onSwitch(event.target.value);
              }}
            >
              {properties.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          </label>
          {active && (
            <label className={label}>
              {t("invTplSelect")}
              <Select
                className={select}
                disabled={busy}
                value={active.id}
                onChange={(event) => setSelected(event.target.value)}
              >
                {templates.map((item, index) => (
                  <option key={item.id} value={item.id}>
                    {index + 1}. {t(purposeLabels[item.purpose])} ·{" "}
                    {item.name.trim() || t("invTplUntitled")}
                    {item.isDefault ? ` · ${t("invTplDefault")}` : ""}
                  </option>
                ))}
              </Select>
            </label>
          )}
        </div>
        <p className="text-sm text-base-content/75">{t("invTplUsage")}</p>
        {active && (
          <fieldset
            disabled={busy}
            className="flex min-w-0 flex-wrap items-end gap-2"
          >
            <label className={`${label} grow basis-48`}>
              {t("invTplNewPurpose")}
              <Select
                className={select}
                value={purpose}
                disabled={full}
                onChange={(event) =>
                  setPurpose(
                    invoiceTemplateSchema.shape.purpose.parse(
                      event.target.value,
                    ),
                  )
                }
              >
                {purposes.map((value) => (
                  <option key={value} value={value}>
                    {t(purposeLabels[value])}
                  </option>
                ))}
              </Select>
            </label>
            <Button disabled={full} onClick={() => add()}>
              {t("invTplCreate")}
            </Button>
            <Button disabled={full} onClick={() => add(active)}>
              {t("invTplDuplicate")}
            </Button>
            <Button
              disabled={active.isDefault}
              onClick={() => edit(makeDefault(templates, active))}
            >
              {t("invTplMakeDefault")}
            </Button>
            <Button
              className="btn-ghost text-error"
              disabled={templates.length === 1}
              onClick={remove}
            >
              {t("invTplDelete")}
            </Button>
          </fieldset>
        )}
        {full && <p className="text-sm">{t("invTplLimit")}</p>}
      </div>
      {status === "loading" && <p role="status">{t("invTplLoading")}</p>}
      {needsReload && (
        <Alert>
          <span>
            {t(status === "conflict" ? "invTplConflict" : "invTplLoadError")}
          </span>
          <Button onClick={reload}>
            {t(status === "conflict" ? "invTplReload" : "retry")}
          </Button>
        </Alert>
      )}
      {status === "saveError" && <Alert>{t("invTplSaveError")}</Alert>}
      {status === "invalid" && unnamed < 0 && (
        <Alert>{t("invTplInvalid")}</Alert>
      )}
      {unnamed >= 0 && (
        <Alert>{t("invTplNameError", { number: unnamed + 1 })}</Alert>
      )}
      {active && saved && (
        <>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className="me-auto text-sm" role="status">
              {dirty
                ? t("invTplDirty")
                : status === "saved" && t("invTplSaved")}
            </span>
            <Button
              disabled={!dirty || busy || needsReload}
              onClick={() => {
                if (window.confirm(discardPrompt)) edit(saved.templates, "");
              }}
            >
              {t("invTplDiscard")}
            </Button>
            <Button
              className="btn-primary"
              disabled={sample || busy || !dirty || needsReload || unnamed >= 0}
              onClick={save}
            >
              {t(status === "saving" ? "invTplSaving" : "invTplSave")}
            </Button>
          </div>
          <div className="grid min-w-0 items-start gap-4 xl:grid-cols-2">
            <fieldset className="min-w-0" disabled={busy}>
              <TemplateFields
                key={active.id}
                template={active}
                onChange={(next) =>
                  edit(
                    templates.map((item) =>
                      item.id === next.id ? next : item,
                    ),
                  )
                }
              />
            </fieldset>
            <div className="min-w-0 xl:sticky xl:top-4">
              {active.name.trim() && (
                <InvoicePreview template={active} propertyId={propertyId} />
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
