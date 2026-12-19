"use client";
import { useQuery } from "@tanstack/react-query";
import { ledgerApi } from "../api/tenant-ledger.api";
import type {
  LedgerFilters,
  LedgerSummary,
} from "../types/tenant-ledger.types";

export const ledgerKeys = {
  all: (tenantId: string) => ["tenant-ledger", tenantId] as const,
  summary: (tenantId: string, from: string, to: string, currency: string) =>
    ["tenant-ledger", tenantId, "summary", from, to, currency] as const,
  page: (tenantId: string, filters: LedgerFilters) =>
    [
      "tenant-ledger",
      tenantId,
      "page",
      filters.from,
      filters.to,
      filters.currency,
      filters.page,
      filters.limit,
    ] as const,
  entry: (tenantId: string, entryId: string) =>
    ["tenant-ledger", tenantId, "entry", entryId] as const,
};

export function useLedgerSummary(
  tenantId: string,
  filters: Pick<LedgerFilters, "from" | "to" | "currency">,
  initial?: LedgerSummary,
) {
  return useQuery({
    queryKey: ledgerKeys.summary(
      tenantId,
      filters.from,
      filters.to,
      filters.currency,
    ),
    queryFn: () => ledgerApi.summary(tenantId, filters),
    initialData: initial,
    staleTime: 30_000,
  });
}
