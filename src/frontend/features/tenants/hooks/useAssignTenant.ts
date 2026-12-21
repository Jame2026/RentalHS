"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { canAssign } from "@/shared/utils/room";
import { useAuth } from "@/frontend/hooks/useAuth";
import { changeTenant } from "../api/tenant.api";
import type { TenantAssignment } from "../types/tenant.types";
import { rentalsKey } from "./useTenants";

// Assigns a tenant to any vacant room chosen at submit time.
export function useAssignTenant() {
  const client = useQueryClient();
  const { demo } = useAuth();
  return useMutation({
    mutationFn: ({ row, name }: { row: TenantAssignment; name: string }) => {
      if (!canAssign(row)) throw new Error("Room is no longer vacant");
      return changeTenant(row, name, demo);
    },
    onSuccess: (updated) => {
      client.setQueryData<TenantAssignment[]>(rentalsKey, (rows) =>
        rows?.map((r) => (r.id === updated.id ? updated : r)),
      );
    },
  });
}
