import Form from "next/form";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { ReportFilter, ReportView } from "@/shared/types/report.types";
import { localName } from "@/shared/utils/localized";
import { reportAllKey, textOf } from "@/shared/utils/report-text";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Select } from "@/frontend/components/ui/Select";

// Built from the report's own list of filters. It is a plain form, so the
// choices end up in the address.
export function ReportFilters({ view }: { view: ReportView }) {
  const t = useTranslations();
  const locale = useLocale();
  const { report, filters, options, sort, dir } = view;
  const path = `/${locale}${report.route}`;

  const input = (name: string, type: "date" | "month") => (
    <FormField key={name} label={t("repFilter_" + name)}>
      {({ id }) => (
        <Input id={id} type={type} name={name} defaultValue={filters[name]} />
      )}
    </FormField>
  );
  const select = (
    name: string,
    label: string,
    choices: { value: string; label: string }[],
    kind: string,
  ) => (
    <FormField key={name} label={label}>
      {({ id }) => (
        <Select
          id={id}
          className="w-full"
          name={name}
          defaultValue={filters[name] ?? ""}
        >
          <option value="">{t(reportAllKey(kind))}</option>
          {choices.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </Select>
      )}
    </FormField>
  );
  const control = (filter: ReportFilter) => {
    switch (filter.kind) {
      case "property":
      case "tenant":
        return select(
          filter.kind + "Id",
          t("repFilter_" + filter.kind),
          options[filter.kind === "tenant" ? "tenants" : "properties"].map(
            ({ id, name, nameKm }) => ({
              value: id,
              label: localName(name, nameKm, locale),
            }),
          ),
          filter.kind,
        );
      case "dates":
        return [input("from", "date"), input("to", "date")];
      case "month":
        return input("month", "month");
      case "months":
        return [input("fromMonth", "month"), input("toMonth", "month")];
      default:
        return select(
          filter.kind,
          t("repFilter_" + filter.kind),
          filter.choices.map((choice) => ({
            value: choice.value,
            label: textOf(choice.label, locale),
          })),
          filter.kind,
        );
    }
  };
  return (
    <Form
      action={path}
      // The fields start again from the address after every change.
      key={JSON.stringify(filters)}
      className="panel grid items-end gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      <input type="hidden" name="sort" value={sort} />
      <input type="hidden" name="dir" value={dir} />
      {report.filters.map(control)}
      <div className="flex gap-2">
        <button className="btn btn-primary">{t("repApply")}</button>
        <Link className="btn btn-ghost" href={path}>
          {t("repClear")}
        </Link>
      </div>
    </Form>
  );
}
