"use client";
import { useAuth } from "./useAuth";
export function usePermissions() {
  const { session, demo } = useAuth();
  return { canManage: demo || !!session, canPersist: !demo && !!session };
}
