import type { Rental } from "@/shared/rental";
import { apiClient } from "../../lib/api-client";
export async function downloadInvoice(row: Rental, demo: boolean) {
  const response = await apiClient("/api/invoice", demo ? row : { id: row.id });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await response.blob());
  link.download = row.unit + ".pdf";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
