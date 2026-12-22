import { readApi } from "@/frontend/lib/server-api";
import type { RoomFormOptions } from "@/shared/types/property.types";
import { RoomSettings } from "@/frontend/features/rooms/RoomSettings";

export default async function RoomSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ form?: string }>;
}) {
  const [{ form }, options] = await Promise.all([
    searchParams,
    readApi<RoomFormOptions>("room-options"),
  ]);
  return <RoomSettings key={form ?? ""} options={options} formId={form} />;
}
