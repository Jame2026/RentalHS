"use client";
import { useCallback, useState } from "react";
import type { LedgerFilters } from "../types/tenant-ledger.types";
import { filterQuery } from "../utils/ledger-format";

// Filters live in the URL so a refresh or a shared link shows the same view.
export function useLedgerFilters(initial: LedgerFilters) {
  const [filters, setFilters] = useState(initial);
  const update = useCallback((change: Partial<LedgerFilters>) => {
    setFilters((current) => {
      const next = { ...current, ...change };
      const query = filterQuery(next).toString();
      window.history.replaceState(
        null,
        "",
        window.location.pathname + (query ? "?" + query : ""),
      );
      return next;
    });
  }, []);
  return { filters, update };
}
