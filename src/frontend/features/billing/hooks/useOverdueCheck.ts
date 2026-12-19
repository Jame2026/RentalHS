"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { billingApi } from "../api/billing.api";
import { billingKeys } from "./useBillableContracts";

export function useOverdueCheck(propertyId: string, enabled: boolean) {
  const client = useQueryClient();
  const preview = useQuery({
    queryKey: billingKeys.overdue(propertyId),
    queryFn: () => billingApi.overduePreview(propertyId),
    enabled,
    staleTime: 0,
  });
  const apply = useMutation({
    mutationFn: (invoiceIds: string[]) =>
      billingApi.overdueApply(propertyId, invoiceIds),
    onSuccess: (result) => {
      if (!result.sample)
        void client.invalidateQueries({ queryKey: ["billing"] });
    },
  });
  return { preview, apply };
}
