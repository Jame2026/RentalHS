import { readApi } from "@/frontend/lib/server-api";
import type { Rental } from "@/shared/schemas/room.schema";
import type { TenantPerson } from "@/shared/types/tenant-profile.types";
import type { RegistrationRoom } from "@/shared/types/tenant-registration.types";
import { notFound } from "next/navigation";
import { TenantRegistrationPage } from "@/frontend/features/tenants/TenantRegistrationPage";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ tenant?: string }>;
}) {
  const { tenant: id } = await searchParams;
  const [initial, { rooms, properties, tenant }] = await Promise.all([
    readApi<Rental[]>("rentals"),
    readApi<{
      rooms: RegistrationRoom[];
      properties: { id: string; name: string }[];
      tenant: TenantPerson | null;
    }>("tenant-registration", { tenant: id ? String(id) : undefined }),
  ]);
  if (id && !tenant) notFound();
  return (
    <TenantRegistrationPage
      initial={initial}
      rooms={rooms}
      properties={properties}
      tenant={tenant}
    />
  );
}
