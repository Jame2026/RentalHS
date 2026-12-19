"use client";
import { useQuery } from "@tanstack/react-query";
import { billingApi } from "../api/billing.api";
import type { BillingContractsResponse } from "../types/billing.types";

export const billingKeys = {
  contracts: (period: string, propertyId: string) =>
    ["billing", "contracts", period, propertyId] as const,
  summary: (period: string, propertyId: string) =>
    ["billing", "summary", period, propertyId] as const,
  automation: ["billing", "automation"] as const,
  history: (propertyId: string) => ["billing", "history", propertyId] as const,
  overdue: (propertyId: string) => ["billing", "overdue", propertyId] as const,
};

// Server-rendered data seeds the first period; other periods load on demand.
export function useBillableContracts(
  period: string,
  propertyId: string,
  initial?: BillingContractsResponse,
) {
  return useQuery({
    queryKey: billingKeys.contracts(period, propertyId),
    queryFn: () => billingApi.contracts(period, propertyId),
    initialData: initial,
    staleTime: 30_000,
  });
}
