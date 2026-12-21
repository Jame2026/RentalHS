import { readApi } from "@/frontend/lib/server-api";
import type { Rental } from "@/shared/schemas/room.schema";
import type { RoomFormOptions } from "@/shared/types/property.types";
import Dashboard from "@/frontend/features/dashboard/Dashboard";
import { roomStatuses } from "@/shared/constants/statuses";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const [{ status }, initial, roomOptions] = await Promise.all([
    searchParams,
    readApi<Rental[]>("rentals"),
    readApi<RoomFormOptions>("room-options"),
  ]);
  const initialStatus = roomStatuses.find((value) => value === status);
  return (
    <Dashboard
      initial={initial}
      roomOptions={roomOptions}
      view="rooms"
      initialStatus={initialStatus}
    />
  );
}
