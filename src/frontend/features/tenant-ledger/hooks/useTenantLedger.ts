"use client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ledgerApi } from "../api/tenant-ledger.api";
import type { LedgerFilters, LedgerPage } from "../types/tenant-ledger.types";
import { ledgerKeys } from "./useLedgerSummary";

export function useTenantLedger(
  tenantId: string,
  filters: LedgerFilters,
  initial?: LedgerPage,
) {
  return useQuery({
    queryKey: ledgerKeys.page(tenantId, filters),
    queryFn: () => ledgerApi.page(tenantId, filters),
    initialData: initial,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}
