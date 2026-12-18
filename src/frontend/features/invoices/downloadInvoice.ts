import type { Rental } from "@/shared/schemas/room.schema";
import { apiClient } from "../../lib/api-client";
export async function downloadInvoice(row: Rental, demo: boolean) {
  const response = await apiClient(
    "/api/v1/invoices",
    demo ? row : { id: row.id },
  );
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await response.blob());
  link.download = row.unit + ".pdf";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
