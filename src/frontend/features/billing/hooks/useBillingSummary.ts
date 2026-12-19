"use client";
import { useQuery } from "@tanstack/react-query";
import { billingApi } from "../api/billing.api";
import type { BillingSummary } from "../types/billing.types";
import { billingKeys } from "./useBillableContracts";

export function useBillingSummary(
  period: string,
  propertyId: string,
  initial?: BillingSummary,
) {
  return useQuery({
    queryKey: billingKeys.summary(period, propertyId),
    queryFn: () => billingApi.summary(period, propertyId),
    initialData: initial,
    staleTime: 30_000,
  });
}
