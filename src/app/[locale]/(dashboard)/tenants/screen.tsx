import { readApi } from "@/frontend/lib/server-api";
import type { Rental } from "@/shared/schemas/room.schema";
import type { UnassignedTenant } from "@/shared/types/tenant-profile.types";
import { TenantPage } from "@/frontend/features/tenants/TenantPage";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const [{ q }, initial, unassigned] = await Promise.all([
    searchParams,
    readApi<Rental[]>("rentals"),
    readApi<UnassignedTenant[]>("unassigned-tenants"),
  ]);
  return (
    <TenantPage
      initial={initial}
      unassigned={unassigned}
      mode="list"
      initialQuery={q?.slice(0, 80)}
    />
  );
}
