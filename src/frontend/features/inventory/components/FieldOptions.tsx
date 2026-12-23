"use client";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  assetCategories,
  assetCategoryLabel,
} from "@/shared/schemas/asset.schema";
import { useTranslations } from "next-intl";
import { apiClient } from "@/frontend/lib/api-client";
import { Alert } from "@/frontend/components/ui/Alert";
import { Input } from "@/frontend/components/ui/Input";
import { Select } from "@/frontend/components/ui/Select";
import {
  assetFields,
  canDefault,
  isAssetField,
  choiceLabels,
  choiceSchema,
  changeSchema,
  fields,
  formFields,
  limits,
  stockGroups,
  stockUnits,
  updateChoices,
  type ChoiceField,
  type Choices,
} from "@/shared/schemas/inventory-choices";
import type { InventoryOptions } from "../InventorySettings";

const key = (id: string) => ["inventory-choices", id];
const url = (id: string) =>
  "/api/v1/inventory-options/" + encodeURIComponent(id);
const sampleKey = "rhms.demo.inventoryChoices";

export function useChoices(id: string, demo = false) {
  return useQuery({
    queryKey: [...key(id), demo],
    enabled: !!id || demo,
    staleTime: 0,
    refetchOnWindowFocus: "always",
    retry: false,
    queryFn: async () => {
      if (demo)
        return choiceSchema.parse(
          JSON.parse(sessionStorage.getItem(sampleKey) ?? '{"version":0}'),
        );
      const response = await fetch(url(id), { cache: "no-store" });
      if (!response.ok) throw Error();
      return choiceSchema.parse(await response.json());
    },
  });
}

export function uniqueOptions(items: string[]) {
  const seen = new Set<string>();
  return items.filter((v) => {
    const k = v.trim().toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function FieldOptions({
  options,
  initialProperty,
}: {
  options: InventoryOptions;
  initialProperty?: string;
}) {
  const t = useTranslations();
  const { list, demo } = options;
  const id = initialProperty
    ? (list.managed.find((p) => p.id === initialProperty)?.id ?? "")
    : (list.managed[0]?.id ?? "");
  const requested = useSearchParams().get("field");
  const [field, setField] = useState<ChoiceField>(
    fields.find((f) => f === requested) ?? "locations",
  );
  const kind = formFields.asset.some((f) => f === field) ? "asset" : "stock";
  const [group, setGroup] = useState("");
  const [dirty, setDirty] = useState(false);
  const query = useChoices(id, demo);
  const choices = query.data;
  const rows = list.suggestions?.filter((r) => r.propertyId === id) ?? [];
  const categories =
    choices?.categories ??
    uniqueOptions([...stockGroups, ...list.categories.map((c) => c.name)]);
  const category = categories.includes(group) ? group : (categories[0] ?? "");
  const defaults = {
    locations: uniqueOptions([
      t("invStore"),
      t("invCloset"),
      ...rows.map((r) => r.storageLocation),
    ]),
    suppliers: uniqueOptions(rows.map((r) => r.preferredSupplier)),
    categories,
    assetCategories: [...assetCategories],
    trackingModes: [...assetFields.trackingModes.options],
    conditions: [...assetFields.conditions.options],
    trackingStatuses: [...assetFields.trackingStatuses.options],
    units: stockUnits,
    brands: [],
    subcategories: stockGroups.includes(category)
      ? t("invSubs" + stockGroups.indexOf(category)).split("|")
      : [],
  };
  const initial =
    field === "subcategories"
      ? choices?.subcategories?.find((g) => g.category === category)?.items
      : choices?.[field];
  const canSwitch = () => !dirty || window.confirm(t("invDiscardChoices"));
  function openField(next: ChoiceField) {
    if (next === field || !canSwitch()) return;
    setField(next);
    setDirty(false);
    // Keep the open list after a reload.
    const address = new URL(window.location.href);
    address.searchParams.set("field", next);
    window.history.replaceState(null, "", address);
  }
  return (
    <section className="panel grid gap-5 p-5">
      <h2 className="text-lg font-semibold">{t("invChoices")}</h2>
      <div role="group" aria-label={t("invChoices")} className="join">
        {(["stock", "asset"] as const).map((form) => (
          <button
            key={form}
            type="button"
            className={
              "btn btn-sm join-item " +
              (kind === form ? "btn-primary" : "btn-outline")
            }
            aria-pressed={kind === form}
            onClick={() => {
              if (kind !== form) openField(formFields[form][0]);
            }}
          >
            {t(form === "stock" ? "invTabStock" : "invTabAssets")}
          </button>
        ))}
      </div>
      {demo && <Alert tone="info">{t("propDemoForms")}</Alert>}
      <div
        className={
          field === "subcategories" ? "grid gap-4 sm:grid-cols-2" : undefined
        }
      >
        <label className="grid gap-1">
          {t("invChoiceField")}
          <Select
            value={field}
            onChange={(e) => openField(e.target.value as ChoiceField)}
          >
            {formFields[kind].map((f) => (
              <option key={f} value={f}>
                {t(choiceLabels[f])}
              </option>
            ))}
          </Select>
        </label>
        {field === "subcategories" && (
          <label className="grid gap-1">
            {t("invFieldCategory")}
            <Select
              value={category}
              onChange={(e) => {
                if (canSwitch()) {
                  setGroup(e.target.value);
                  setDirty(false);
                }
              }}
            >
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </label>
        )}
      </div>
      {!id && !demo ? (
        <Alert tone="info">{t("invNeedProperty")}</Alert>
      ) : query.isError ? (
        <Alert>{t("propLoadError")}</Alert>
      ) : !choices ? (
        <span className="loading loading-spinner" />
      ) : field === "subcategories" && !category ? (
        <Alert>{t("invNeedCategory")}</Alert>
      ) : (
        <ChoiceEditor
          key={JSON.stringify([id, field, category])}
          propertyId={id}
          field={field}
          category={category}
          choices={choices}
          initial={initial ?? defaults[field]}
          demo={!!demo}
          onDirty={setDirty}
        />
      )}
    </section>
  );
}

function ChoiceEditor({
  propertyId,
  field,
  category,
  choices,
  initial,
  demo,
  onDirty,
}: {
  propertyId: string;
  field: ChoiceField;
  category: string;
  choices: Choices;
  initial: string[];
  demo: boolean;
  onDirty: (dirty: boolean) => void;
}) {
  const t = useTranslations(),
    client = useQueryClient();
  const [draft, setDraft] = useState<{
    version: number;
    items: string[];
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const isAsset = field === "assetCategories";
  const items =
    draft?.items ??
    (isAsset ? initial.map((v) => assetCategoryLabel(v, t)) : initial);
  function edit(next: string[]) {
    setDraft({ version: draft?.version ?? choices.version, items: next });
    onDirty(true);
    setMessage("");
  }
  async function save() {
    if (!draft || busy) return;
    const input = changeSchema.safeParse({
      field,
      version: draft.version,
      values: isAsset
        ? items.map(
            (v) =>
              assetCategories.find(
                (code) =>
                  assetCategoryLabel(code, t).toLowerCase() ===
                  v.trim().toLowerCase(),
              ) ?? v,
          )
        : items,
      ...(field === "subcategories" ? { category } : {}),
    });
    if (!input.success) {
      setMessage("invInvalidChoices");
      return;
    }
    setBusy(true);
    try {
      const next = demo
        ? updateChoices(choices, input.data)
        : choiceSchema.parse(
            await (
              await apiClient(url(propertyId), input.data, "PATCH")
            ).json(),
          );
      if (!next) throw Error("HTTP 409");
      if (demo) sessionStorage.setItem(sampleKey, JSON.stringify(next));
      client.setQueryData([...key(propertyId), demo], next);
      setDraft(null);
      onDirty(false);
      setMessage("invSaved");
    } catch (err) {
      setMessage(
        err instanceof Error && err.message === "HTTP 409"
          ? "invErrorConflict"
          : "invErrorGeneric",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <fieldset
      disabled={busy}
      className="grid min-w-0 gap-3 border-t border-base-300 pt-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">
          {t(choiceLabels[field])} ({items.length})
        </h3>
        {!isAssetField(field) && (
          <button
            className="btn btn-sm btn-outline"
            disabled={items.length >= 200}
            onClick={() => edit([...items, ""])}
          >
            {t("invAddChoice")}
          </button>
        )}
      </div>
      {isAssetField(field) ? (
        <>
          <label className="grid gap-1">
            {t("invDefaultOption")}
            <Select
              value={items[0]}
              onChange={(e) => {
                const value = e.target.value;
                edit([value, ...items.filter((v) => v !== value)]);
              }}
            >
              {items.filter(canDefault).map((value) => (
                <option key={value} value={value}>
                  {t(assetFields[field].prefix + value)}
                </option>
              ))}
            </Select>
          </label>
          {assetFields[field].options.map((value) => (
            <label className="flex items-center gap-3 py-1" key={value}>
              <input
                type="checkbox"
                className="checkbox checkbox-primary"
                checked={items.includes(value)}
                disabled={items[0] === value}
                onChange={(e) =>
                  edit(
                    e.target.checked
                      ? [...items, value]
                      : items.filter((v) => v !== value),
                  )
                }
              />
              {t(assetFields[field].prefix + value)}
            </label>
          ))}
        </>
      ) : (
        items.map((value, i) => (
          <div key={i} className="flex items-center gap-2">
            <Input
              aria-label={t(choiceLabels[field]) + " " + (i + 1)}
              maxLength={limits[field]}
              value={value}
              onChange={(e) =>
                edit(items.map((v, j) => (j === i ? e.target.value : v)))
              }
            />
            <button
              className="btn btn-ghost text-error-text"
              disabled={isAsset && items.length === 1}
              onClick={() => edit(items.filter((_, j) => j !== i))}
            >
              {t("invRemoveChoice")}
            </button>
          </div>
        ))
      )}
      {message && (
        <Alert tone={message === "invSaved" ? "success" : "error"}>
          {t(message)}
        </Alert>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <button
          className="btn btn-ghost"
          disabled={!draft}
          onClick={() => {
            setDraft(null);
            onDirty(false);
            setMessage("");
          }}
        >
          {t("invCancel")}
        </button>
        <button className="btn btn-primary" disabled={!draft} onClick={save}>
          {t(busy ? "invSaving" : "invSave")}
        </button>
      </div>
    </fieldset>
  );
}
