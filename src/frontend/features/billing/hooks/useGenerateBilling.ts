"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { billingApi } from "../api/billing.api";
import type {
  BillingContractsResponse,
  BillingResult,
} from "../types/billing.types";
import { billingKeys } from "./useBillableContracts";

// Marks generated contracts as billed in the cached list. Demo runs save
// nothing on the server, so the cache is the only record of them.
function markBilled(
  data: BillingContractsResponse | undefined,
  result: BillingResult,
) {
  if (!data) return data;
  const invoices = new Map(
    result.results.flatMap((row) =>
      row.invoice ? [[row.contractId, row.invoice] as const] : [],
    ),
  );
  return {
    ...data,
    contracts: data.contracts.map((row) => {
      const invoice = invoices.get(row.id);
      return invoice
        ? {
            ...row,
            status: "billed" as const,
            invoice: { id: invoice.id, number: invoice.number },
          }
        : row;
    }),
  };
}

export function useGenerateBilling(period: string, propertyId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (contracts: { id: string; expectedTotalMinor: string }[]) =>
      billingApi.generate(period, propertyId, contracts),
    onSuccess: async (result) => {
      const key = billingKeys.contracts(period, propertyId);
      if (result.sample) {
        client.setQueryData<BillingContractsResponse>(key, (data) =>
          markBilled(data, result),
        );
        return;
      }
      await client.invalidateQueries({ queryKey: ["billing"] });
    },
  });
}
