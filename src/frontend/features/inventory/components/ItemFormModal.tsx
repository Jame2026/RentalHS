"use client";
import { useState, type FormEvent } from "react";
import { useChoices, uniqueOptions } from "./FieldOptions";
import {
  stockGroups as groups,
  stockUnits,
} from "@/shared/schemas/inventory-choices";
import { useLocale, useTranslations } from "next-intl";
import { currencies } from "@/shared/constants/currencies";
import type { Currency } from "@/shared/types/currency.types";
import type {
  InventoryActionResult,
  InventoryRow,
} from "@/shared/types/inventory.types";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { InventoryImage } from "./InventoryImage";
import { useRouter } from "next/navigation";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { Select } from "@/frontend/components/ui/Select";
import {
  createInventoryItem,
  errorMessageKey,
  updateInventoryItem,
} from "../api/inventory.api";

export function ItemFormModal({
  suggestions = [],
  item,
  properties,
  categories,
  hidden = [],
  layout = "modal",
  onClose,
  onSaved,
}: {
  suggestions?: Pick<
    InventoryRow,
    "propertyId" | "storageLocation" | "preferredSupplier"
  >[];
  item: InventoryRow | null;
  properties: { id: string; name: string; currency: Currency }[];
  categories: { id: string; name: string }[];
  hidden?: string[];
  layout?: "page" | "modal";
  onClose: () => void;
  onSaved: (result: InventoryActionResult, noticeKey: string) => void;
}) {
  const t = useTranslations();
  const isEdit = item !== null;
  const defaultProperty = properties[0];

  const [propertyId, setPropertyId] = useState(
    item?.propertyId ?? defaultProperty?.id ?? "",
  );
  const router = useRouter();
  const locale = useLocale();
  const { data: lists } = useChoices(propertyId);
  const units = lists?.units ?? stockUnits;
  const rows = suggestions.filter((s) => s.propertyId === propertyId);
  const locations =
    lists?.locations ??
    uniqueOptions([
      t("invStore"),
      t("invCloset"),
      ...rows.map((r) => r.storageLocation),
    ]);
  const suppliers =
    lists?.suppliers ?? uniqueOptions(rows.map((r) => r.preferredSupplier));
  const [group, setGroup] = useState(
    item && groups.includes(item.category)
      ? t("invGroup" + groups.indexOf(item.category))
      : (item?.category ?? ""),
  );
  const [image, setImage] = useState(item?.image ?? "");
  const [opening, setOpening] = useState("0");
  const [notice, setNotice] = useState(false);
  const [pickedUnit, setPickedUnit] = useState<string | undefined>(item?.unit);
  const custom = pickedUnit === "";
  const [currency, setCurrency] = useState<Currency>(
    item?.currency ?? defaultProperty?.currency ?? "USD",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const options =
    lists?.categories ??
    uniqueOptions([...groups, ...categories.map((c) => c.name)]);
  const label = (name: string) =>
    groups.includes(name) ? t("invGroup" + groups.indexOf(name)) : name;
  const category =
    groups.find(
      (name) => label(name).toLowerCase() === group.trim().toLowerCase(),
    ) ?? group.trim();
  const subs =
    lists?.subcategories?.find((g) => g.category === category)?.items ??
    (groups.includes(category)
      ? t("invSubs" + groups.indexOf(category)).split("|")
      : []);
  const hasStock = /[1-9១-៩]/.test(opening);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const field = (name: string) => String(data.get(name) ?? "").trim();
    const existing = categories.find(
      (c) => c.name.toLowerCase() === category.toLowerCase(),
    );
    const payload = {
      name: field("name"),
      categoryId: existing?.id ?? "",
      newCategory: existing ? "" : category,
      subcategory: field("subcategory"),
      unit: field(custom ? "custom" : "unit"),
      currency,
      brand: field("brand"),
      barcode: field("barcode"),
      preferredSupplier: field("preferredSupplier"),
      storageLocation: field("storageLocation"),
      lowStockLevel: field("lowStockLevel"),
      notes: field("notes"),
      image,
    };
    setBusy(true);
    setError("");
    setNotice(false);
    try {
      const result = item
        ? await updateInventoryItem(item.id, {
            ...payload,
            version: item.version,
          })
        : await createInventoryItem({
            ...payload,
            propertyId,
            openingQuantity: opening.trim() || "0",
            openingUnitCost: field("openingUnitCost"),
          });
      if (
        !item &&
        (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
          "another"
      ) {
        form.reset();
        setGroup("");
        setOpening("0");
        setImage("");
        setPickedUnit(undefined);
        setNotice(true);
        form.querySelector<HTMLInputElement>('[name="name"]')?.focus();
        router.refresh();
      } else onSaved(result, "invSaved");
    } catch (err) {
      setError(t(errorMessageKey(err)));
    } finally {
      setBusy(false);
    }
  }
  const fieldClass = "grid min-w-0 content-start gap-1.5";
  const heading = "sm:col-span-2 font-semibold text-primary";
  const form = (
    <form onSubmit={submit} className="grid gap-4">
      <a
        className="link link-primary justify-self-end text-sm"
        target="_blank"
        rel="noopener"
        href={
          "/" +
          locale +
          "/settings/inventory?tab=choices&property=" +
          encodeURIComponent(propertyId)
        }
      >
        {t("invManageChoices")} ↗
      </a>
      {notice && <Alert tone="success">{t("invSaved")}</Alert>}
      {!item && properties.length > 1 && (
        <label className={fieldClass}>
          {t("invFieldProperty")} *
          <Select
            required
            value={propertyId}
            onChange={(e) => {
              setPropertyId(e.target.value);
              setPickedUnit(undefined);
              setGroup("");
              setCurrency(
                properties.find((p) => p.id === e.target.value)!.currency,
              );
            }}
          >
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </label>
      )}
      <section className="grid gap-4 sm:grid-cols-2">
        <h3 className={heading}>{t("invBasic")}</h3>
        <label className={fieldClass}>
          {t("invFieldName")} *
          <Input
            name="name"
            required
            maxLength={150}
            defaultValue={item?.name}
          />
        </label>
        <label className={fieldClass}>
          {t("invCode")}
          <Input readOnly value={item?.sku ?? t("invAuto")} />
        </label>
        <label className={fieldClass}>
          {t("invFieldCategory")} *
          <Input
            list="stock-groups"
            required
            maxLength={80}
            value={group}
            onChange={(e) => setGroup(e.target.value)}
            placeholder={t("invCategoryHint")}
          />
          <datalist id="stock-groups">
            {options.map((name) => (
              <option key={name} value={label(name)} />
            ))}
          </datalist>
        </label>
        {!hidden.includes("subcategory") && (
          <>
            {" "}
            <label className={fieldClass}>
              {t("invSub")}
              <Input
                key={category}
                name="subcategory"
                list="subgroups"
                maxLength={80}
                defaultValue={
                  category === item?.category ? item.subcategory : ""
                }
              />
              <datalist id="subgroups">
                {subs.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </datalist>
            </label>
          </>
        )}
        {!hidden.includes("brand") && (
          <>
            {" "}
            <label className={fieldClass}>
              {t("invBrand")}
              <datalist id="brands">
                {lists?.brands?.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </datalist>
              <Input
                list="brands"
                name="brand"
                maxLength={100}
                defaultValue={item?.brand}
              />
            </label>
          </>
        )}
        <div className={fieldClass}>
          <label className={fieldClass}>
            {t("invFieldUnit")} *
            <Select
              required={!custom}
              name="unit"
              value={pickedUnit ?? units[0]}
              onChange={(e) => setPickedUnit(e.target.value)}
            >
              {pickedUnit && !units.includes(pickedUnit) && (
                <option value={pickedUnit}>{pickedUnit}</option>
              )}
              {units.map((u) => (
                <option key={u} value={u}>
                  {stockUnits.includes(u)
                    ? t("invUnit" + stockUnits.indexOf(u))
                    : u}
                </option>
              ))}
              <option value="">{t("invCustom")}</option>
            </Select>
          </label>
          {custom && (
            <Input
              aria-label={t("invCustom")}
              name="custom"
              maxLength={20}
              required
              defaultValue={item?.unit}
            />
          )}
        </div>
      </section>
      <section className="grid gap-4 border-t border-base-300 pt-4 sm:grid-cols-2">
        <h3 className={heading}>{t("invStockCost")}</h3>
        {!item && !hidden.includes("opening") && (
          <>
            <label className={fieldClass}>
              {t("invOpening")}
              <Input
                inputMode="decimal"
                value={opening}
                onChange={(e) => setOpening(e.target.value)}
              />
            </label>
            <label className={fieldClass}>
              {t("invOpeningCost")}
              {hasStock ? " *" : ""}
              <Input
                inputMode="decimal"
                name="openingUnitCost"
                disabled={!hasStock}
                required={hasStock}
              />
            </label>
            <p className="text-sm text-secondary-text sm:col-span-2">
              {t("invOpeningHint")}
            </p>
          </>
        )}
        <label className={fieldClass}>
          {t("invFieldCurrency")} *
          <Select
            required
            value={currency}
            disabled={item?.hasMovements}
            onChange={(e) => setCurrency(e.target.value as Currency)}
          >
            {currencies.map((code) => (
              <option key={code}>{code}</option>
            ))}
          </Select>
        </label>
        {!hidden.includes("lowStockLevel") && (
          <>
            {" "}
            <label className={fieldClass}>
              {t("invFieldLowStock")}
              <Input
                name="lowStockLevel"
                inputMode="decimal"
                defaultValue={item?.lowStockLevel ?? ""}
              />
            </label>
          </>
        )}
        {!hidden.includes("storageLocation") && (
          <>
            {" "}
            <label className={fieldClass}>
              {t("invStorage")}
              <Input
                key={propertyId}
                name="storageLocation"
                list="locations"
                maxLength={100}
                readOnly={!!item && item.quantity !== "0"}
                defaultValue={item?.storageLocation}
              />
              <datalist id="locations">
                {locations.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </datalist>
            </label>
          </>
        )}
        {!hidden.includes("preferredSupplier") && (
          <>
            {" "}
            <label className={fieldClass}>
              {t("invPreferred")}
              <Input
                key={propertyId}
                name="preferredSupplier"
                list="suppliers"
                maxLength={120}
                defaultValue={item?.preferredSupplier}
              />
              <datalist id="suppliers">
                {suppliers.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </datalist>
            </label>
          </>
        )}
      </section>
      {["image", "barcode", "notes"].some((k) => !hidden.includes(k)) && (
        <details className="border-y border-base-300 py-3">
          <summary className="cursor-pointer font-medium">
            {t("invAdditional")}
          </summary>
          <div className="grid gap-4 pt-4 sm:grid-cols-2">
            {!hidden.includes("image") && (
              <>
                {" "}
                <InventoryImage value={image} onChange={setImage} />
              </>
            )}
            {!hidden.includes("barcode") && (
              <>
                {" "}
                <label className={fieldClass}>
                  {t("invBarcode")}
                  <Input
                    name="barcode"
                    maxLength={80}
                    defaultValue={item?.barcode}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.preventDefault();
                    }}
                  />
                </label>
              </>
            )}
            {!hidden.includes("notes") && (
              <>
                {" "}
                <label className="grid gap-2 sm:col-span-2">
                  {t("invFieldNotes")}
                  <textarea
                    className="textarea w-full"
                    name="notes"
                    maxLength={1000}
                    defaultValue={item?.notes}
                  />
                </label>
              </>
            )}
          </div>
        </details>
      )}
      {error && <Alert>{error}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          className="btn-ghost"
          onClick={onClose}
          disabled={busy}
        >
          {t("invCancel")}
        </Button>
        {!item && (
          <Button
            type="submit"
            value="another"
            className="btn-outline"
            disabled={busy}
          >
            {t("invAnother")}
          </Button>
        )}
        <Button type="submit" className="btn-primary" disabled={busy}>
          {t(busy ? "invSaving" : "invSaveItem")}
        </Button>
      </div>
    </form>
  );
  return layout === "page" ? (
    <div className="panel p-5">{form}</div>
  ) : (
    <Modal
      title={t(isEdit ? "invEditItem" : "invAddItem")}
      onClose={onClose}
      className="max-w-3xl"
    >
      {form}
    </Modal>
  );
}
