"use client";
import { useTranslations } from "next-intl";
import { ArrowDownTrayIcon, PrinterIcon } from "@/frontend/lib/icons";

const outline =
  "btn btn-sm h-10 min-h-10 rounded-lg border-base-300 bg-base-100 font-semibold text-base-content";

export function LedgerExportButtons({
  busy,
  onPrint,
  onCsv,
}: {
  busy: boolean;
  onPrint: () => void;
  onCsv: () => void;
}) {
  const t = useTranslations();
  return (
    <>
      <button type="button" className={outline} onClick={onPrint}>
        <PrinterIcon aria-hidden="true" className="size-4" />
        {t("ledgerPrint")}
      </button>
      <button
        type="button"
        className={outline}
        onClick={onCsv}
        disabled={busy}
        aria-busy={busy}
      >
        <ArrowDownTrayIcon aria-hidden="true" className="size-4" />
        {busy ? t("ledgerExporting") : t("ledgerCsv")}
      </button>
    </>
  );
}
