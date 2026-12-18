import { TenantPage } from "@/frontend/features/tenants/TenantPage";
import { getOwnerRentals } from "@/backend/modules/dashboard";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <TenantPage
      initial={await getOwnerRentals()}
      mode="details"
      id={(await params).id}
    />
  );
}
