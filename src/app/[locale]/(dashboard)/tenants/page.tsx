import { TenantPage } from "@/frontend/features/tenants/TenantPage";
import { getOwnerRentals } from "@/backend/modules/dashboard";
import { getUnassignedTenants } from "@/backend/modules/tenants";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  // First, because it sends signed-out users to the login page.
  const initial = await getOwnerRentals();
  return (
    <TenantPage
      initial={initial}
      unassigned={await getUnassignedTenants()}
      mode="list"
      initialQuery={q?.slice(0, 80)}
    />
  );
}
