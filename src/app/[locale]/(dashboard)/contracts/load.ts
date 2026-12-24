import { notFound } from "next/navigation";
import { ApiReadError, readApi } from "@/frontend/lib/server-api";
import type { ContractDetail } from "@/shared/types/contract.types";

// Null when the user may not view contracts. Unknown ones are a 404.
export async function loadContract(id: string) {
  try {
    return await readApi<ContractDetail>(`contracts/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiReadError && error.code === "NOT_FOUND") notFound();
    if (error instanceof ApiReadError && error.code === "FORBIDDEN")
      return null;
    throw error;
  }
}
