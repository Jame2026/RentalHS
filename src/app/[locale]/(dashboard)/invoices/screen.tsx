import { readApi } from "@/frontend/lib/server-api";
import type { Rental } from "@/shared/schemas/room.schema";
import Dashboard from "@/frontend/features/dashboard/Dashboard";
export default async function Page() {
  return (
    <Dashboard initial={await readApi<Rental[]>("rentals")} view="invoices" />
  );
}
