import { notFound } from "next/navigation";
import { TenantRegistrationPage } from "@/frontend/features/tenants/TenantRegistrationPage";
import { getOwnerRentals } from "@/backend/modules/dashboard";
import {
  getRegistrationProperties,
  getRegistrationRooms,
  getUnassignedTenant,
} from "@/backend/modules/tenants";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ tenant?: string }>;
}) {
  const { tenant: id } = await searchParams;
  // First, because it sends signed-out users to the login page.
  const initial = await getOwnerRentals();
  const [rooms, properties, tenant] = await Promise.all([
    getRegistrationRooms(),
    getRegistrationProperties(),
    id ? getUnassignedTenant(String(id)) : null,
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
