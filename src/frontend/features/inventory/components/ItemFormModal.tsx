"use client";
import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { currencies } from "@/shared/constants/currencies";
import type { Currency } from "@/shared/types/currency.types";
import type {
  InventoryActionResult,
  InventoryRow,
} from "@/shared/types/inventory.types";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { Select } from "@/frontend/components/ui/Select";
import {
  createInventoryItem,
  errorMessageKey,
  updateInventoryItem,
} from "../api/inventory.api";

export function ItemFormModal({
  item,
  properties,
  categories,
  onClose,
  onSaved,
}: {
  item: InventoryRow | null;
  properties: { id: string; name: string; currency: Currency }[];
  categories: { id: string; name: string }[];
  onClose: () => void;
  onSaved: (result: InventoryActionResult, noticeKey: string) => void;
}) {
  const t = useTranslations();
  const isEdit = item !== null;
  const defaultProperty = properties[0];

  const [propertyId, setPropertyId] = useState(
    item?.propertyId ?? defaultProperty?.id ?? "",
  );
  const [name, setName] = useState(item?.name ?? "");
  const [creatingCategory, setCreatingCategory] = useState(
    categories.length === 0,
  );
  const [categoryId, setCategoryId] = useState(
    item?.categoryId ?? categories[0]?.id ?? "",
  );
  const [newCategory, setNewCategory] = useState("");
  const [unit, setUnit] = useState(item?.unit ?? "");
  const [currency, setCurrency] = useState<Currency>(
    item?.currency ?? defaultProperty?.currency ?? "USD",
  );
  const [lowStockLevel, setLowStockLevel] = useState(item?.lowStockLevel ?? "");
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const payload = {
        name: name.trim(),
        categoryId: creatingCategory ? "" : categoryId,
        newCategory: creatingCategory ? newCategory.trim() : "",
        unit: unit.trim(),
        currency,
        lowStockLevel: lowStockLevel.trim(),
        notes: notes.trim(),
      };
      const result = isEdit
        ? await updateInventoryItem(item.id, {
            ...payload,
            version: item.version,
          })
        : await createInventoryItem({ propertyId, ...payload });
      onSaved(result, "invSaved");
    } catch (err) {
      setError(t(errorMessageKey(err)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={t(isEdit ? "invEditItem" : "invAddItem")} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        {error && <Alert>{error}</Alert>}

        {!isEdit && properties.length > 1 && (
          <FormField label={t("invFieldProperty")}>
            {(props) => (
              <Select
                {...props}
                value={propertyId}
                required
                onChange={(e) => {
                  const nextId = e.target.value;
                  setPropertyId(nextId);
                  const found = properties.find((p) => p.id === nextId);
                  if (found) setCurrency(found.currency);
                }}
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        )}

        <FormField label={t("invFieldName")}>
          {(props) => (
            <Input
              {...props}
              value={name}
              maxLength={150}
              required
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </FormField>

        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-base">{t("invFieldCategory")}</span>
            {categories.length > 0 && (
              <button
                type="button"
                className="link link-primary text-xs"
                onClick={() => setCreatingCategory((prev) => !prev)}
              >
                {t(
                  creatingCategory
                    ? "invChooseCategoryToggle"
                    : "invNewCategoryToggle",
                )}
              </button>
            )}
          </div>
          {creatingCategory ? (
            <Input
              aria-label={t("invFieldNewCategory")}
              placeholder={t("invFieldNewCategory")}
              value={newCategory}
              maxLength={80}
              required
              onChange={(e) => setNewCategory(e.target.value)}
            />
          ) : (
            <Select
              aria-label={t("invFieldCategory")}
              value={categoryId}
              required
              onChange={(e) => setCategoryId(e.target.value)}
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </Select>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t("invFieldUnit")}>
            {(props) => (
              <Input
                {...props}
                value={unit}
                maxLength={20}
                required
                onChange={(e) => setUnit(e.target.value)}
              />
            )}
          </FormField>

          <FormField
            label={t("invFieldCurrency")}
            hint={item?.hasMovements ? t("invCurrencyLocked") : undefined}
          >
            {(props) => (
              <Select
                {...props}
                value={currency}
                disabled={item?.hasMovements}
                onChange={(e) => setCurrency(e.target.value as Currency)}
              >
                {currencies.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        </div>

        <FormField
          label={t("invFieldLowStock")}
          hint={t("invFieldLowStockHint")}
        >
          {(props) => (
            <Input
              {...props}
              inputMode="decimal"
              value={lowStockLevel}
              onChange={(e) => setLowStockLevel(e.target.value)}
            />
          )}
        </FormField>

        <FormField label={t("invFieldNotes")}>
          {(props) => (
            <textarea
              {...props}
              className="textarea textarea-bordered w-full"
              rows={2}
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          )}
        </FormField>

        <div className="flex justify-end gap-2 pt-2">
          <Button className="btn-ghost" onClick={onClose} disabled={busy}>
            {t("invCancel")}
          </Button>
          <Button type="submit" className="btn-primary" disabled={busy}>
            {t(busy ? "invSaving" : "invSave")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
