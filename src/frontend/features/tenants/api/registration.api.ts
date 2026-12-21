import type { TenantProfileInput } from "@/shared/schemas/tenant-profile.schema";
import type { TenantRegistrationInput } from "@/shared/schemas/tenant-registration.schema";
import type { RegistrationResult } from "@/shared/types/tenant-registration.types";
import { apiClient } from "@/frontend/lib/api-client";

// JSON, or a form carrying the same JSON when there is a photo to send.
async function send(
  path: string,
  method: "POST" | "PATCH",
  input: unknown,
  photo: File | null,
) {
  if (!photo) return apiClient(path, input, method);
  const body = new FormData();
  body.set("data", JSON.stringify(input));
  body.set("photo", photo);
  const response = await fetch(path, { method, body });
  if (!response.ok) throw new Error("HTTP " + response.status);
  return response;
}

export async function registerTenant(
  input: TenantRegistrationInput,
  photo: File | null,
) {
  const response = await send("/api/v1/tenants/register", "POST", input, photo);
  return (await response.json()) as RegistrationResult;
}

export const saveTenantProfile = (
  roomId: string,
  input: TenantProfileInput,
  photo: File | null,
) =>
  send(
    `/api/v1/tenants/${encodeURIComponent(roomId)}/profile`,
    "PATCH",
    input,
    photo,
  );
