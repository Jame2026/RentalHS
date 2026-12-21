import Dashboard from "@/frontend/features/dashboard/Dashboard";
import { getOwnerRentals } from "@/backend/modules/dashboard";
import { getRoomFormOptions } from "@/backend/modules/rooms";
import { roomStatuses } from "@/shared/constants/statuses";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const initialStatus = roomStatuses.find((value) => value === status);
  // First, because it sends signed-out users to the login page.
  const initial = await getOwnerRentals();
  return (
    <Dashboard
      initial={initial}
      roomOptions={await getRoomFormOptions()}
      view="rooms"
      initialStatus={initialStatus}
    />
  );
}
