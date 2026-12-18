"use client";
import { useQuery, skipToken } from "@tanstack/react-query";
import type { TenantAssignment } from "../types/tenant.types";
export const rentalsKey = ["rentals"] as const;
export function useTenants(initial: TenantAssignment[]) {
  return (
    useQuery<TenantAssignment[]>({
      queryKey: rentalsKey,
      queryFn: skipToken,
      initialData: initial,
    }).data ?? initial
  );
}
