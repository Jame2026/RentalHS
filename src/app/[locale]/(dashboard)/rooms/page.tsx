import Dashboard from "@/frontend/features/dashboard/Dashboard";
import { getOwnerRentals } from "@/backend/modules/dashboard";
import { roomStatuses } from "@/shared/constants/statuses";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const initialStatus = roomStatuses.find((value) => value === status);
  return (
    <Dashboard
      initial={await getOwnerRentals()}
      view="rooms"
      initialStatus={initialStatus}
    />
  );
}
