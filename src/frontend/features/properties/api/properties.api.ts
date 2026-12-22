import type {
  PropertyFileInput,
  PropertyInput,
} from "@/shared/schemas/property.schema";
import type {
  PropertyActionResult,
  PropertyDetail,
} from "@/shared/types/property.types";
import { apiClient } from "@/frontend/lib/api-client";
import { settingsRecord } from "@/shared/schemas/property-settings";

const base = "/api/v1/properties";
const url = (id: string) => `${base}/${encodeURIComponent(id)}`;
const send = async (path: string, input: unknown, method?: "PATCH") =>
  (await (await apiClient(path, input, method)).json()) as PropertyActionResult;

export const propertiesApi = {
  saveSettings: (input: PropertyInput, property?: PropertyDetail) =>
    property
      ? send(
          "/api/properties/" + encodeURIComponent(property.id),
          { ...settingsRecord(input), version: property.version },
          "PATCH",
        )
      : send("/api/properties", settingsRecord(input)),
  detail: async (id: string) => {
    const response = await fetch(url(id));
    if (!response.ok) throw new Error("HTTP " + response.status);
    return (await response.json()) as PropertyDetail;
  },
  create: (input: PropertyInput) => send(base, input),
  update: (id: string, input: PropertyInput & { version: string }) =>
    send(url(id), input, "PATCH"),
  upload: async (
    id: string,
    { file, ...input }: PropertyFileInput & { file: File },
  ) => {
    const form = new FormData();
    for (const [key, value] of Object.entries(input)) form.set(key, value);
    form.set("file", file);
    const response = await fetch(url(id) + "/files", {
      method: "POST",
      body: form,
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
  },
  removeFile: async (id: string, fileId: string) => {
    const response = await fetch(propertiesApi.fileUrl(id, fileId), {
      method: "DELETE",
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
  },
  fileUrl: (id: string, fileId: string): string =>
    `${url(id)}/files/${encodeURIComponent(fileId)}`,
  archive: (id: string) => send(url(id) + "/archive", {}),
  restore: (id: string) => send(url(id) + "/restore", {}),
  remove: async (id: string) => {
    const response = await fetch(url(id), { method: "DELETE" });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return (await response.json()) as PropertyActionResult;
  },
  maintenance: (roomId: string, maintenance: boolean) =>
    send(
      `/api/v1/rooms/${encodeURIComponent(roomId)}/maintenance`,
      { maintenance },
      "PATCH",
    ),
};

// The message to show for a failed request. Each action says what a conflict
// means for it.
export function propertyErrorKey(error: Error, conflict: string) {
  switch (error.message) {
    case "HTTP 400":
      return "conErrorInvalid";
    case "HTTP 403":
    case "HTTP 404":
      return "propDenied";
    case "HTTP 409":
      return conflict;
    default:
      return "conErrorFailed";
  }
}
