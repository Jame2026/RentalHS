import { TenantPage } from "@/frontend/features/tenants/TenantPage";
import { getOwnerRentals } from "@/backend/modules/dashboard";
import { getTenantProfile } from "@/backend/modules/tenants";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  // First, because it sends signed-out users to the login page.
  const initial = await getOwnerRentals();
  return (
    <TenantPage
      initial={initial}
      mode="details"
      id={id}
      profile={await getTenantProfile(id)}
    />
  );
}
