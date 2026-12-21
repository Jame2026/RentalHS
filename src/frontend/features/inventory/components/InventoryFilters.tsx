"use client";
import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/frontend/components/ui/Button";
import { Input } from "@/frontend/components/ui/Input";
import { Select } from "@/frontend/components/ui/Select";

export type InventoryFilterValues = {
  q: string;
  category: string;
  property: string;
  low: boolean;
  archived: boolean;
};

export function InventoryFilters({
  initial,
  categories,
  properties,
  onApply,
  onReset,
}: {
  initial: InventoryFilterValues;
  categories: { id: string; name: string }[];
  properties: { id: string; name: string }[];
  onApply: (next: InventoryFilterValues) => void;
  onReset: () => void;
}) {
  const t = useTranslations();
  const [q, setQ] = useState(initial.q);
  const [category, setCategory] = useState(initial.category);
  const [property, setProperty] = useState(initial.property);
  const [low, setLow] = useState(initial.low);
  const [archived, setArchived] = useState(initial.archived);

  const hasActive = !!(
    initial.q ||
    initial.category ||
    initial.property ||
    initial.low ||
    initial.archived
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    onApply({ q: q.trim(), category, property, low, archived });
  }

  return (
    <form
      onSubmit={submit}
      className="flex flex-wrap items-end gap-3 p-4"
      aria-label={t("invSearch")}
    >
      <div className="grid min-w-[200px] flex-1 gap-1">
        <label htmlFor="inv-filter-q" className="text-xs font-medium text-secondary-text">
          {t("invSearch")}
        </label>
        <Input
          id="inv-filter-q"
          type="search"
          value={q}
          placeholder={t("invSearchPlaceholder")}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      {properties.length > 1 && (
        <div className="grid min-w-[160px] gap-1">
          <label
            htmlFor="inv-filter-property"
            className="text-xs font-medium text-secondary-text"
          >
            {t("invProperty")}
          </label>
          <Select
            id="inv-filter-property"
            value={property}
            onChange={(e) => setProperty(e.target.value)}
          >
            <option value="">{t("invAllProperties")}</option>
            {properties.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </Select>
        </div>
      )}

      <div className="grid min-w-[160px] gap-1">
        <label
          htmlFor="inv-filter-category"
          className="text-xs font-medium text-secondary-text"
        >
          {t("invCategory")}
        </label>
        <Select
          id="inv-filter-category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">{t("invAllCategories")}</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </Select>
      </div>

      <label className="flex h-10 cursor-pointer items-center gap-2 px-1 text-sm">
        <input
          type="checkbox"
          className="checkbox checkbox-sm"
          checked={low}
          onChange={(e) => setLow(e.target.checked)}
        />
        <span>{t("invLowOnly")}</span>
      </label>

      <label className="flex h-10 cursor-pointer items-center gap-2 px-1 text-sm">
        <input
          type="checkbox"
          className="checkbox checkbox-sm"
          checked={archived}
          onChange={(e) => setArchived(e.target.checked)}
        />
        <span>{t("invShowArchived")}</span>
      </label>

      <Button type="submit" className="btn-outline">
        {t("invFilter")}
      </Button>

      {hasActive && (
        <Button className="btn-ghost" onClick={onReset}>
          {t("invReset")}
        </Button>
      )}
    </form>
  );
}
