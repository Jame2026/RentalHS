"use client";
import { useQuery, skipToken } from "@tanstack/react-query";
import type { TenantAssignment } from "../types/tenant.types";
import { rentalsKey } from "./useTenants";
export function useTenant(id: string) {
  return useQuery({
    queryKey: rentalsKey,
    queryFn: skipToken,
    select: (rows: TenantAssignment[]) => rows.find((r) => r.id === id),
  }).data;
}
