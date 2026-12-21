import type {
  AssetCreateInput,
  AssetTransferInput,
} from "@/shared/schemas/asset.schema";

async function sendJson(url: string, method: string, body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(data?.error ?? "HTTP " + response.status);
  }
  return response.json();
}

export const createAssetRecord = (input: AssetCreateInput) =>
  sendJson("/api/v1/assets", "POST", input) as Promise<{ id: string }>;

export const transferAssetRecord = (id: string, input: AssetTransferInput) =>
  sendJson(
    `/api/v1/assets/${encodeURIComponent(id)}/transfer`,
    "POST",
    input,
  ) as Promise<{ id: string; transferId: string }>;

export const deleteAssetRecord = (id: string) =>
  sendJson(`/api/v1/assets/${encodeURIComponent(id)}`, "DELETE") as Promise<{
    id: string;
  }>;
