"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { DataTable, type Column } from "@/frontend/components/ui/DataTable";
import { Dropdown, dropdownItem } from "@/frontend/components/ui/Dropdown";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { Pagination } from "@/frontend/components/ui/Pagination";
import { usePagination } from "@/frontend/hooks/usePagination";
import {
  EllipsisVerticalIcon,
  MagnifyingGlassIcon,
} from "@/frontend/lib/icons";

export type TableColumn<T> = Column & { render: (row: T) => ReactNode };
export type StatusFilter<T> = {
  of: (row: T) => string;
  options: { value: string; label: string }[];
};

type Props<T extends { id: string }> = {
  title: string;
  rows: T[];
  columns: TableColumn<T>[];
  searchText: (row: T) => string;
  rowLabel: (row: T) => string;
  status?: StatusFilter<T>;
  href?: string; // without locale
  pageSize?: number;
};

// Compact card table with search, an optional status filter, pagination,
// and links to the full page when available.
export function DashboardTable<T extends { id: string }>({
  title,
  rows,
  columns,
  searchText,
  rowLabel,
  status,
  href,
  pageSize = 5,
}: Props<T>) {
  const t = useTranslations();
  const locale = useLocale();
  const [query, setQuery] = useState("");
  const [state, setState] = useState("all");
  const needle = query.trim().toLowerCase();
  const matches = rows.filter(
    (row) =>
      (state === "all" || status?.of(row) === state) &&
      searchText(row).toLowerCase().includes(needle),
  );
  const { items, ...pagination } = usePagination(matches, pageSize);
  const target = href && `/${locale}${href}`;
  return (
    <section className="panel min-w-0">
      <div className="flex flex-wrap items-center gap-2 p-4">
        <h2 className="mr-auto text-base font-semibold khmer-safe">{title}</h2>
        <label className="input input-sm w-full border-base-300 sm:w-44">
          <MagnifyingGlassIcon
            aria-hidden="true"
            className="size-4 text-muted"
          />
          <span className="sr-only">
            {t("searchTable")} · {title}
          </span>
          <input
            type="search"
            value={query}
            placeholder={t("searchTable")}
            onChange={(event) => {
              setQuery(event.target.value);
              pagination.setPage(1);
            }}
          />
        </label>
        {status && (
          <select
            aria-label={t("status") + " · " + title}
            className="select select-sm w-auto border-base-300"
            value={state}
            onChange={(event) => {
              setState(event.target.value);
              pagination.setPage(1);
            }}
          >
            <option value="all">{t("allStatuses")}</option>
            {status.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        )}
        {target && <Link href={target} className="btn btn-ghost btn-sm text-primary-text">
          {t("viewAll")}
        </Link>}
      </div>
      {items.length ? (
        <DataTable
          className="table-sm text-sm"
          columns={target ? [
            ...columns,
            { key: "actions", label: t("actions"), align: "end" },
          ] : columns}
        >
          {items.map((row) => (
            <tr key={row.id} className="hover:bg-base-200/60">
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={`whitespace-nowrap ${
                    column.align === "end" ? "text-right tabular-nums" : ""
                  }`}
                >
                  {column.render(row)}
                </td>
              ))}
              {target && <td className="text-right">
                <Dropdown
                  strategy="fixed"
                  label={t("rowActions", { name: rowLabel(row) })}
                  triggerClassName="btn btn-ghost btn-xs btn-square"
                  panelClassName="w-40"
                  trigger={
                    <EllipsisVerticalIcon
                      aria-hidden="true"
                      className="size-4"
                    />
                  }
                >
                  {(close) => (
                    <Link
                      className={dropdownItem}
                      href={target}
                      onClick={close}
                    >
                      {t("view")}
                    </Link>
                  )}
                </Dropdown>
              </td>}
            </tr>
          ))}
        </DataTable>
      ) : (
        <EmptyState>{t("noRecords")}</EmptyState>
      )}
      <Pagination {...pagination} />
    </section>
  );
}
