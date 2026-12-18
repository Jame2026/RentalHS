import Dashboard from "@/frontend/features/dashboard/Dashboard";
import { getOwnerRentals } from "@/backend/modules/dashboard";
export default async function Page() {
  return <Dashboard initial={await getOwnerRentals()} view="dashboard" />;
}
