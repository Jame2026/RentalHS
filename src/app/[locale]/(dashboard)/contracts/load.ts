import { notFound } from "next/navigation";
import { AppError } from "@/backend/errors/app-error";
import { getContract } from "@/backend/modules/contracts";

// Null when the user may not view contracts. Unknown ones are a 404.
export async function loadContract(id: string) {
  try {
    return await getContract(id);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound();
    if (error instanceof AppError && error.code === "FORBIDDEN") return null;
    throw error;
  }
}
