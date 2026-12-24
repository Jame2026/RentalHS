import type { Rental, RoomInput } from "@/shared/schemas/room.schema";
import type {
  RoomActionResult,
  RoomDetail,
} from "@/shared/types/property.types";
import { apiClient } from "@/frontend/lib/api-client";

export type PhotoFiles = { cover: File | null; gallery: File[] };

// JSON, or a form with the same JSON when there are photos to upload.
async function send(
  path: string,
  method: "POST" | "PATCH",
  data: unknown,
  { cover, gallery }: PhotoFiles,
) {
  if (!cover && !gallery.length)
    return (await apiClient(path, data, method)).json() as Promise<unknown>;
  const form = new FormData();
  form.set("data", JSON.stringify(data));
  if (cover) form.set("cover", cover);
  for (const file of gallery) form.append("gallery", file);
  const response = await fetch(path, { method, body: form });
  if (!response.ok) throw new Error("HTTP " + response.status);
  return response.json() as Promise<unknown>;
}

const url = (id: string) => "/api/v1/rooms/" + encodeURIComponent(id);
// Set when the room is added. An edit never sends them.
const addOnly: readonly string[] = [
  "propertyId",
  "tenant",
  "lastElectricReading",
  "lastWaterReading",
  "lastMeterReadingDate",
] satisfies (keyof RoomInput)[];

export const roomsApi = {
  detail: async (id: string) => {
    const response = await fetch(url(id));
    if (!response.ok) throw new Error("HTTP " + response.status);
    return (await response.json()) as RoomDetail;
  },
  create: async (input: RoomInput, files: PhotoFiles) =>
    (await send("/api/v1/rooms", "POST", input, files)) as Rental,
  update: async (room: RoomDetail, input: RoomInput, files: PhotoFiles) => {
    const fields = Object.entries(input).filter(
      // The status of a rented room follows its contract.
      ([key]) =>
        !addOnly.includes(key) && !(key === "status" && room.hasContract),
    );
    return (await send(
      url(room.id),
      "PATCH",
      { ...Object.fromEntries(fields), version: room.version },
      files,
    )) as RoomActionResult;
  },
  remove: async (id: string) => {
    const response = await fetch(url(id), { method: "DELETE" });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return (await response.json()) as RoomActionResult;
  },
};
