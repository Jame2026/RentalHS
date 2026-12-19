import { TenantPage } from "@/frontend/features/tenants/TenantPage";
import { getOwnerRentals } from "@/backend/modules/dashboard";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  return (
    <TenantPage
      initial={await getOwnerRentals()}
      mode="list"
      initialQuery={q?.slice(0, 80)}
    />
  );
}
