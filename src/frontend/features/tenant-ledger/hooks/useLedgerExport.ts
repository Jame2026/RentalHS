"use client";
import { useState } from "react";
import { useLocale } from "next-intl";
import { ledgerApi } from "../api/tenant-ledger.api";
import type { LedgerFilters } from "../types/tenant-ledger.types";

// CSV downloads through fetch so failures can be shown; print opens the
// statement in a new tab, which prints itself once fonts load.
export function useLedgerExport(
  tenantId: string,
  filters: Partial<LedgerFilters>,
) {
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function downloadCsv() {
    setBusy(true);
    setFailed(false);
    try {
      const { blob, name } = await ledgerApi.csv(tenantId, filters, locale);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  const print = () =>
    window.open(
      ledgerApi.printUrl(tenantId, filters, locale),
      "_blank",
      "noopener",
    );
  return {
    busy,
    failed,
    downloadCsv,
    print,
    pdfUrl: ledgerApi.pdfUrl(tenantId, filters, locale),
  };
}
