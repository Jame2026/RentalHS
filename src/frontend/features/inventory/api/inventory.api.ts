import type {
  AdjustmentInput,
  InventoryItemInput,
  InventoryItemUpdate,
  PurchaseInput,
  ReversalInput,
  UsageInput,
} from "@/shared/schemas/inventory.schema";
import type { InventoryActionResult } from "@/shared/types/inventory.types";

export class InventoryApiError extends Error {
  constructor(public readonly code: string) {
    super(code);
  }
}

async function readResult<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let code = "ERROR";
    try {
      const data = (await response.json()) as { error?: string };
      if (typeof data.error === "string") code = data.error;
    } catch {
      // Ignore non-JSON error bodies.
    }
    throw new InventoryApiError(code);
  }
  return (await response.json()) as T;
}

const sendJson = async <T>(
  url: string,
  method: "POST" | "PATCH",
  body?: unknown,
): Promise<T> =>
  readResult<T>(
    await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    }),
  );

export const errorMessageKey = (error: unknown) => {
  if (error instanceof InventoryApiError) {
    if (error.code === "CONFLICT") return "invErrorConflict";
    if (error.code === "INVALID_INPUT") return "invErrorInvalid";
    if (error.code === "FORBIDDEN") return "invErrorForbidden";
    if (error.code === "NOT_FOUND") return "invErrorNotFound";
  }
  return "invErrorGeneric";
};

export const createInventoryItem = (input: InventoryItemInput) =>
  sendJson<InventoryActionResult>("/api/v1/inventory", "POST", input);

export const updateInventoryItem = (id: string, input: InventoryItemUpdate) =>
  sendJson<InventoryActionResult>(`/api/v1/inventory/${id}`, "PATCH", input);

export const archiveInventoryItem = (id: string) =>
  sendJson<InventoryActionResult>(`/api/v1/inventory/${id}/archive`, "POST");

export const restoreInventoryItem = (id: string) =>
  sendJson<InventoryActionResult>(`/api/v1/inventory/${id}/restore`, "POST");

export async function buyInventoryStock(
  id: string,
  input: PurchaseInput,
  receipt: File | null,
): Promise<InventoryActionResult> {
  if (!receipt) {
    return sendJson<InventoryActionResult>(
      `/api/v1/inventory/${id}/purchases`,
      "POST",
      input,
    );
  }
  const form = new FormData();
  form.set("data", JSON.stringify(input));
  form.set("receipt", receipt);
  return readResult<InventoryActionResult>(
    await fetch(`/api/v1/inventory/${id}/purchases`, {
      method: "POST",
      body: form,
    }),
  );
}

export const recordInventoryUsage = (id: string, input: UsageInput) =>
  sendJson<InventoryActionResult>(
    `/api/v1/inventory/${id}/usage`,
    "POST",
    input,
  );

export const adjustInventoryStock = (id: string, input: AdjustmentInput) =>
  sendJson<InventoryActionResult>(
    `/api/v1/inventory/${id}/adjustments`,
    "POST",
    input,
  );

export const transferInventory = (
  itemId: string,
  requestKey: string,
  from: string,
  to: string,
) =>
  sendJson<InventoryActionResult>(
    "/api/v1/inventory/" + itemId + "/transfers",
    "POST",
    { requestKey, from, to },
  );
export const reverseInventoryMovement = (
  itemId: string,
  movementId: string,
  input: ReversalInput,
  returning = false,
) =>
  sendJson<InventoryActionResult>(
    `/api/v1/inventory/${itemId}/movements/${movementId}/${returning ? "return" : "reverse"}`,
    "POST",
    input,
  );

export async function fetchItemRooms(
  id: string,
): Promise<{ id: string; unit: string }[]> {
  return readResult<{ id: string; unit: string }[]>(
    await fetch(`/api/v1/inventory/${id}/rooms`, { cache: "no-store" }),
  );
}
