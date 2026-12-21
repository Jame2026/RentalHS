"use client";
import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { Rental, RoomInput } from "@/shared/schemas/room.schema";
import type { RoomFormOptions } from "@/shared/types/property.types";
import { Button } from "@/frontend/components/ui/Button";
import { Dropdown, dropdownItem } from "@/frontend/components/ui/Dropdown";
import {
  ArrowDownTrayIcon,
  ArrowUpTrayIcon,
  ChevronDownIcon,
  ClipboardDocumentListIcon,
  DocumentTextIcon,
} from "@/frontend/lib/icons";
import type { FormDataSource } from "../../properties/excel/workbook";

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

function rentalToFormSource(
  room: Rental,
  options: RoomFormOptions,
): Extract<FormDataSource, { sheet: "Room" }> {
  const property = options.properties.find(
    (p) => p.name.trim() === (room.property ?? "").trim(),
  );
  const type = options.types.find(
    (k) => k.name.trim() === (room.type ?? "").trim(),
  );
  const minor = Number(room.rentMinor || 0);
  const rent =
    room.currency === "USD" ? (minor / 100).toFixed(2) : String(minor);
  const values: RoomInput = {
    propertyId: property?.id ?? options.properties[0]?.id ?? "",
    roomTypeId: type?.id ?? options.types[0]?.id ?? "",
    unit: room.unit,
    floor: String(room.floor ?? property?.floors[0] ?? 1),
    capacity: String(room.capacity ?? 2),
    currency: room.currency,
    status: room.status === "maintenance" ? "maintenance" : "available",
    rent,
    defaultDeposit: "",
    electricityMeter: "",
    waterMeter: "",
    notes: "",
    tenant: room.tenant,
    coverImageUrl: room.coverImageUrl ?? "",
  };
  return { sheet: "Room", options, values };
}

export function RoomExcelActions({
  options,
  source,
  rows,
  apply,
  disabled,
}: {
  options?: RoomFormOptions;
  apply: (data: { values: RoomInput; manual: boolean }) => void;
  disabled?: boolean;
} & (
  | {
      source: () => Extract<FormDataSource, { sheet: "Room" }>;
      rows?: never;
    }
  | { rows: Rental[]; source?: never }
)) {
  const t = useTranslations();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const isList = !!rows;
  const canImport = !isList || !!options?.properties.length;

  async function run(action: "template" | "export" | "exportForms" | File) {
    setBusy(true);
    setError("");
    setLoaded(false);
    try {
      const excel = await import("../../properties/excel/workbook");
      try {
        if (typeof action === "string") {
          if (action === "template") {
            const buffer = await excel.exportRoomTemplate(t);
            downloadBuffer(buffer, "RHMS-Room-Template.xlsx");
          } else if (isList && action === "exportForms") {
            const records = rows.map((room) =>
              rentalToFormSource(
                room,
                options ?? { properties: [], types: [] },
              ),
            );
            const buffer = await excel.exportRoomForms(t, rows, records);
            downloadBuffer(buffer, "RHMS-Rooms-Forms.xlsx");
          } else if (isList) {
            const buffer = await excel.exportRooms(t, rows);
            downloadBuffer(buffer, "RHMS-Rooms.xlsx");
          } else {
            const data = source();
            const buffer = await excel.exportWorkbook(t, data);
            downloadBuffer(buffer, "RHMS-Room.xlsx");
          }
        } else {
          if (
            action.size > 2_000_000 ||
            !action.name.toLowerCase().endsWith(".xlsx")
          )
            throw new excel.ExcelError("excelInvalid");
          const importOptions = options ?? source?.().options;
          if (!importOptions) throw new excel.ExcelError("excelInvalid");
          const data = await excel.importWorkbook(await action.arrayBuffer(), {
            sheet: "Room",
            options: importOptions,
          });
          if (data.sheet === "Room") {
            apply({ values: data.values, manual: data.manual });
            setLoaded(true);
          }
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

  const buttonClass = isList
    ? "btn border-base-300 bg-base-100 text-base-content shadow-none hover:bg-base-200"
    : "btn btn-sm border-base-300 bg-base-100 text-base-content shadow-none hover:bg-base-200";

  return (
    <fieldset
      disabled={disabled || busy}
      aria-busy={busy}
      className={
        isList ? "contents" : "grid min-w-0 gap-2 rounded-lg bg-base-200 p-3"
      }
    >
      <div
        className={isList ? "contents" : "flex flex-wrap items-center gap-2"}
      >
        {canImport && (
          <Dropdown
            label={t("excelImport")}
            align={isList ? "end" : "start"}
            triggerClassName={buttonClass}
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
        {isList ? (
          <Dropdown
            label={t("excelExport")}
            triggerClassName={buttonClass}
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
                      {t("excelExportRoomForms")}
                    </span>
                    <span className="block text-xs text-secondary-text">
                      {t("excelExportRoomFormsHint")}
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
                      {t("excelExportRoomsList")}
                    </span>
                    <span className="block text-xs text-secondary-text">
                      {t("excelExportRoomsListHint")}
                    </span>
                  </span>
                </button>
              </>
            )}
          </Dropdown>
        ) : (
          <Button
            className="btn-sm border-base-300 bg-base-100 text-base-content shadow-none hover:bg-base-200"
            onClick={() => run("export")}
          >
            <ArrowDownTrayIcon aria-hidden="true" className="size-4" />
            {t("excelExport")}
          </Button>
        )}
        {canImport && (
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
      ) : isList ? (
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
