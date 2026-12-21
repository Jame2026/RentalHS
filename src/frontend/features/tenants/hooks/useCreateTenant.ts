"use client";
import { canAssign } from "@/shared/utils/room";
import { useUpdateTenant } from "./useUpdateTenant";
import type { TenantAssignment } from "../types/tenant.types";
export function useCreateTenant(row: TenantAssignment) {
  const mutation = useUpdateTenant(row);
  return {
    ...mutation,
    mutateAsync: async (name: string) => {
      if (!canAssign(row) || !name.trim())
        throw new Error("Expected a vacant unit and tenant name");
      return mutation.mutateAsync(name);
    },
  };
}
