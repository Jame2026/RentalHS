import { readApi } from "@/frontend/lib/server-api";
import type { Rental } from "@/shared/schemas/room.schema";
import type { TenantProfile } from "@/shared/types/tenant-profile.types";
import { TenantPage } from "@/frontend/features/tenants/TenantPage";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [initial, profile] = await Promise.all([
    readApi<Rental[]>("rentals"),
    readApi<TenantProfile | null>("tenant-profile", { roomId: id }),
  ]);
  return (
    <TenantPage initial={initial} mode="details" id={id} profile={profile} />
  );
}
