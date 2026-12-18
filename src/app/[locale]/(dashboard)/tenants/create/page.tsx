import { TenantPage } from "@/frontend/features/tenants/TenantPage";
import { getOwnerRentals } from "@/backend/modules/dashboard";
export default async function Page() {
  return <TenantPage initial={await getOwnerRentals()} mode="create" />;
}
