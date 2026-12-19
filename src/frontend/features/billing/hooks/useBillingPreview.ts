"use client";
import { useMutation } from "@tanstack/react-query";
import { billingApi } from "../api/billing.api";

export function useBillingPreview(period: string, propertyId: string) {
  return useMutation({
    mutationFn: (contractIds: string[]) =>
      billingApi.preview(period, propertyId, contractIds),
  });
}
