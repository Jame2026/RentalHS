import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { assignmentActions } from "@/shared/schemas/room-assignment.schema";
import type { AssignmentHistory } from "@/shared/types/room-assignment.types";
import { localName } from "@/shared/utils/localized";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { DateSelect } from "@/frontend/components/ui/DateSelect";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Select } from "@/frontend/components/ui/Select";
import { HistoryList } from "./HistoryList";

export type HistoryFilters = Partial<
  Record<"propertyId" | "action" | "q" | "from" | "to", string>
>;

// The filters are a plain form, so a filtered list has its own link.
export function AssignmentHistoryPage({
  data,
  filters,
}: {
  data: AssignmentHistory;
  filters: HistoryFilters;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { rows, page, limit, total, property, properties } = data;
  const pages = Math.max(1, Math.ceil(total / limit));
  const base = `/${locale}/room-assignments`;
  const link = (target: number) =>
    `${base}/history?${new URLSearchParams({ ...filters, page: String(target) })}`;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageHeader
        title={t("asnHistoryAll")}
        subtitle={property && localName(property.name, property.nameKm, locale)}
        actions={
          <Link
            className="btn"
            href={`${base}?propertyId=${encodeURIComponent(property?.id ?? "")}`}
          >
            {t("conBack")}
          </Link>
        }
      />
      <form className="panel grid items-end gap-3 p-4 sm:grid-cols-2 xl:grid-cols-6">
        {properties.length > 1 ? (
          <FormField label={t("asnProperty")}>
            {({ id }) => (
              <Select
                id={id}
                className="w-full"
                name="propertyId"
                defaultValue={property?.id}
              >
                {properties.map((row) => (
                  <option key={row.id} value={row.id}>
                    {localName(row.name, row.nameKm, locale)}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        ) : (
          <input type="hidden" name="propertyId" value={property?.id ?? ""} />
        )}
        <FormField label={t("asnSearch")}>
          {({ id }) => (
            <Input
              id={id}
              type="search"
              name="q"
              maxLength={80}
              defaultValue={filters.q}
            />
          )}
        </FormField>
        <FormField label={t("asnAction")}>
          {({ id }) => (
            <Select
              id={id}
              className="w-full"
              name="action"
              defaultValue={filters.action ?? ""}
            >
              <option value="">{t("asnAnyAction")}</option>
              {assignmentActions.map((action) => (
                <option key={action} value={action}>
                  {t("asnAction_" + action)}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        {(["from", "to"] as const).map((name) => (
          <FormField
            key={name}
            label={t(name === "from" ? "asnFrom" : "asnTo")}
          >
            {({ id }) => (
              <DateSelect
                id={id}
                name={name}
                defaultValue={filters[name]}
              />
            )}
          </FormField>
        ))}
        <button className="btn btn-primary">{t("asnApply")}</button>
      </form>
      <section className="panel p-5">
        {rows.length ? (
          <HistoryList rows={rows} />
        ) : (
          <EmptyState>{t("asnNoMatch")}</EmptyState>
        )}
      </section>
      {pages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-sm">
          {page > 1 && (
            <Link className="btn btn-sm h-9" href={link(page - 1)}>
              {t("asnPrevious")}
            </Link>
          )}
          <span className="khmer-safe">
            {t("asnPageOf", { page: String(page), pages: String(pages) })}
          </span>
          {page < pages && (
            <Link className="btn btn-sm h-9" href={link(page + 1)}>
              {t("asnNext")}
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
