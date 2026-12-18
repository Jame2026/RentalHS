"use client";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/frontend/hooks/useAuth";
import { changeTenant } from "../api/tenant.api";
import type { TenantAssignment } from "../types/tenant.types";
import { rentalsKey } from "./useTenants";
export function useUpdateTenant(row: TenantAssignment) {
  const client = useQueryClient();
  const { demo } = useAuth();
  return useMutation({
    mutationFn: (name: string) => changeTenant(row, name, demo),
    onSuccess: (updated) => {
      client.setQueryData<TenantAssignment[]>(rentalsKey, (rows) =>
        rows?.map((r) => (r.id === updated.id ? updated : r)),
      );
    },
  });
}
