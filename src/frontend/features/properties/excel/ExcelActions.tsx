"use client";
import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/frontend/components/ui/Button";
import type { FormDataSource, importWorkbook } from "./workbook";

type Imported = Awaited<ReturnType<typeof importWorkbook>>;
const mime =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export function ExcelActions({
  source,
  apply,
  disabled,
}: {
  source: () => FormDataSource;
  apply: (data: Imported) => void;
  disabled: boolean;
}) {
  const t = useTranslations();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  async function run(action: "template" | "export" | File) {
    setBusy(true);
    setError("");
    setLoaded(false);
    try {
      const excel = await import("./workbook");
      try {
        if (typeof action === "string") {
          const data = action === "export" ? source() : undefined;
          const buffer = await excel.exportWorkbook(t, data);
          const href = URL.createObjectURL(new Blob([buffer], { type: mime }));
          const anchor = document.createElement("a");
          anchor.href = href;
          anchor.download =
            "RHMS-" + (data?.sheet ?? "Property-Room-Template") + ".xlsx";
          anchor.click();
          setTimeout(() => URL.revokeObjectURL(href), 30000);
        } else {
          if (
            action.size > 2_000_000 ||
            !action.name.toLowerCase().endsWith(".xlsx")
          )
            throw new excel.ExcelError("excelInvalid");
          const data = await excel.importWorkbook(
            await action.arrayBuffer(),
            source(),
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
  return (
    <fieldset
      disabled={disabled || busy}
      aria-busy={busy}
      className="grid min-w-0 gap-2 rounded-lg bg-base-200 p-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Button className="btn-sm" onClick={() => run("template")}>
          {t("excelTemplate")}
        </Button>
        <Button className="btn-sm" onClick={() => file.current?.click()}>
          {t("excelImport")}
        </Button>
        <Button className="btn-sm" onClick={() => run("export")}>
          {t("excelExport")}
        </Button>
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
      </div>
      {error ? (
        <p role="alert" className="text-sm text-error-text">
          {error}
        </p>
      ) : (
        <p role="status" className="text-sm text-secondary-text">
          {t(busy ? "excelBusy" : loaded ? "excelLoaded" : "excelHelp")}
        </p>
      )}
    </fieldset>
  );
}
