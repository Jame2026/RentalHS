"use client";
import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/frontend/components/ui/Button";
import { Dropdown, dropdownItem } from "@/frontend/components/ui/Dropdown";
import {
  ArrowDownTrayIcon,
  ArrowUpTrayIcon,
  ChevronDownIcon,
  DocumentTextIcon,
  ClipboardDocumentListIcon,
} from "@/frontend/lib/icons";
import type {
  PropertyExportRecord,
  PropertyList,
} from "@/shared/types/property.types";
import { propertiesApi } from "../api/properties.api";
import type { FormDataSource, importWorkbook } from "./workbook";

type Imported = Awaited<ReturnType<typeof importWorkbook>>;
const mime =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
function downloadBuffer(buffer: ArrayBuffer, filename: string) {
  const href = URL.createObjectURL(new Blob([buffer], { type: mime }));
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(href), 30000);
}
export function ExcelActions({
  source,
  apply,
  disabled,
  list,
  exportRecords,
}: {
  apply: (data: Imported) => void;
  disabled?: boolean;
} & (
  | { source: () => FormDataSource; list?: never; exportRecords?: never }
  | {
      list: PropertyList;
      exportRecords?: PropertyExportRecord[];
      source?: never;
    }
)) {
  const t = useTranslations();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  async function run(action: "template" | "export" | "exportForms" | File) {
    setBusy(true);
    setError("");
    setLoaded(false);
    try {
      const excel = await import("./workbook");
      try {
        if (typeof action === "string") {
          if (list && action === "exportForms") {
            const records = exportRecords
              ? exportRecords.map((record) => ({
                  sheet: "Property" as const,
                  canBill: record.canBill,
                  values: record.values,
                }))
              : (
                  await Promise.all(
                    list.rows.map((row) => propertiesApi.detail(row.id)),
                  )
                ).map((detail) => ({
                  sheet: "Property" as const,
                  canBill: detail.profile.billing !== null,
                  values: detail.profile,
                }));
            const buffer = await excel.exportPropertyForms(t, list, records);
            downloadBuffer(
              buffer,
              list.archived
                ? "RHMS-Properties-Archived-Forms.xlsx"
                : "RHMS-Properties-Active-Forms.xlsx",
            );
          } else if (action === "template") {
            const buffer = await excel.exportPropertyTemplate(t);
            downloadBuffer(buffer, "RHMS-Property-Template.xlsx");
          } else {
            const data = action === "export" ? source?.() : undefined;
            const buffer = list
              ? await excel.exportProperties(t, list)
              : await excel.exportWorkbook(t, data);
            downloadBuffer(
              buffer,
              list
                ? list.archived
                  ? "RHMS-Properties-Archived.xlsx"
                  : "RHMS-Properties-Active.xlsx"
                : "RHMS-" + (data?.sheet ?? "Property-Room-Template") + ".xlsx",
            );
          }
        } else {
          if (
            action.size > 2_000_000 ||
            !action.name.toLowerCase().endsWith(".xlsx")
          )
            throw new excel.ExcelError("excelInvalid");
          const data = await excel.importWorkbook(
            await action.arrayBuffer(),
            source?.() ?? { sheet: "Property", canBill: true },
          );
          apply(data);
          setLoaded(true);
        }
      } catch (e) {
        if (!(e instanceof excel.ExcelError)) throw e;
        setError(
          e.message.startsWith("excel")
            ? t(e.message)
            : t("excelBadField", { field: t(e.message) }),
        );
      }
    } catch {
      setError(
        t(typeof action === "string" ? "excelExportError" : "excelInvalid"),
      );
    } finally {
      setBusy(false);
    }
  }
  const listButtonClass =
    "btn border-base-300 bg-base-100 text-base-content shadow-none hover:bg-base-200";
  return (
    <fieldset
      disabled={disabled || busy}
      aria-busy={busy}
      className={
        list ? "contents" : "grid min-w-0 gap-2 rounded-lg bg-base-200 p-3"
      }
    >
      <div className={list ? "contents" : "flex flex-wrap items-center gap-2"}>
        {list ? (
          <>
            {list.canCreate && (
              <Dropdown
                label={t("excelImport")}
                triggerClassName={listButtonClass}
                panelClassName="w-72"
                trigger={
                  <>
                    <ArrowUpTrayIcon aria-hidden="true" className="size-4" />
                    {t("excelImport")}
                    <ChevronDownIcon aria-hidden="true" className="size-4" />
                  </>
                }
              >
                {(close) => (
                  <>
                    <button
                      type="button"
                      className={`${dropdownItem} items-start`}
                      onClick={() => {
                        close();
                        file.current?.click();
                      }}
                    >
                      <ArrowUpTrayIcon
                        aria-hidden="true"
                        className="mt-0.5 size-4 shrink-0"
                      />
                      <span className="min-w-0">
                        <span className="block font-medium">
                          {t("excelImport")}
                        </span>
                        <span className="block text-xs text-secondary-text">
                          {t("excelImportFileHint")}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className={`${dropdownItem} items-start`}
                      onClick={() => {
                        close();
                        void run("template");
                      }}
                    >
                      <DocumentTextIcon
                        aria-hidden="true"
                        className="mt-0.5 size-4 shrink-0"
                      />
                      <span className="min-w-0">
                        <span className="block font-medium">
                          {t("excelTemplate")}
                        </span>
                        <span className="block text-xs text-secondary-text">
                          {t("excelTemplateHint")}
                        </span>
                      </span>
                    </button>
                  </>
                )}
              </Dropdown>
            )}
            <Dropdown
              label={t("excelExport")}
              triggerClassName={listButtonClass}
              panelClassName="w-72"
              trigger={
                <>
                  <ArrowDownTrayIcon aria-hidden="true" className="size-4" />
                  {t("excelExport")}
                  <ChevronDownIcon aria-hidden="true" className="size-4" />
                </>
              }
            >
              {(close) => (
                <>
                  <button
                    type="button"
                    className={`${dropdownItem} items-start`}
                    onClick={() => {
                      close();
                      void run("exportForms");
                    }}
                  >
                    <ClipboardDocumentListIcon
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0"
                    />
                    <span className="min-w-0">
                      <span className="block font-medium">
                        {t("excelExportForms")}
                      </span>
                      <span className="block text-xs text-secondary-text">
                        {t("excelExportFormsHint")}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`${dropdownItem} items-start`}
                    onClick={() => {
                      close();
                      void run("export");
                    }}
                  >
                    <ArrowDownTrayIcon
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0"
                    />
                    <span className="min-w-0">
                      <span className="block font-medium">
                        {t("excelExportList")}
                      </span>
                      <span className="block text-xs text-secondary-text">
                        {t("excelExportListHint")}
                      </span>
                    </span>
                  </button>
                </>
              )}
            </Dropdown>
          </>
        ) : (
          <>
            <Dropdown
              label={t("excelImport")}
              align="start"
              triggerClassName="btn btn-sm border-base-300 bg-base-100 text-base-content shadow-none hover:bg-base-200"
              panelClassName="w-72"
              trigger={
                <>
                  <ArrowUpTrayIcon aria-hidden="true" className="size-4" />
                  {t("excelImport")}
                  <ChevronDownIcon aria-hidden="true" className="size-4" />
                </>
              }
            >
              {(close) => (
                <>
                  <button
                    type="button"
                    className={`${dropdownItem} items-start`}
                    onClick={() => {
                      close();
                      file.current?.click();
                    }}
                  >
                    <ArrowUpTrayIcon
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0"
                    />
                    <span className="min-w-0">
                      <span className="block font-medium">
                        {t("excelImport")}
                      </span>
                      <span className="block text-xs text-secondary-text">
                        {t("excelImportFileHint")}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`${dropdownItem} items-start`}
                    onClick={() => {
                      close();
                      void run("template");
                    }}
                  >
                    <DocumentTextIcon
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0"
                    />
                    <span className="min-w-0">
                      <span className="block font-medium">
                        {t("excelTemplate")}
                      </span>
                      <span className="block text-xs text-secondary-text">
                        {t("excelTemplateHint")}
                      </span>
                    </span>
                  </button>
                </>
              )}
            </Dropdown>
            <Button
              className="btn-sm border-base-300 bg-base-100 text-base-content shadow-none hover:bg-base-200"
              onClick={() => run("export")}
            >
              <ArrowDownTrayIcon aria-hidden="true" className="size-4" />
              {t("excelExport")}
            </Button>
          </>
        )}
        {(!list || list.canCreate) && (
          <input
            hidden
            type="file"
            ref={file}
            accept={".xlsx," + mime}
            onChange={(e) => {
              const selected = e.target.files?.[0];
              e.target.value = "";
              if (selected) void run(selected);
            }}
          />
        )}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-error-text">
          {error}
        </p>
      ) : list ? (
        busy && (
          <span className="sr-only" role="status">
            {t("excelBusy")}
          </span>
        )
      ) : (
        <p role="status" className="text-sm text-secondary-text">
          {t(busy ? "excelBusy" : loaded ? "excelLoaded" : "excelHelp")}
        </p>
      )}
    </fieldset>
  );
}
