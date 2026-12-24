import type { z } from "zod";
import type {
  moveInSchema,
  transferPreviewSchema,
  transferSchema,
} from "@/shared/schemas/room-assignment.schema";
import type { ApiError } from "@/shared/types/api.types";
import type { ContractDetail } from "@/shared/types/contract.types";
import type {
  AssignmentResult,
  TransferPreview,
} from "@/shared/types/room-assignment.types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch("/api/v1/" + path, init);
  if (response.ok) return response.json();
  const failure: Partial<ApiError> = await response.json().catch(() => ({}));
  throw new Error(failure.error ?? "HTTP " + response.status);
}
const send = <T>(path: string, data: unknown, method = "POST") =>
  request<T>(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
const one = (id: string, rest: string) =>
  `room-assignments/${encodeURIComponent(id)}/${rest}`;

export const assignmentsApi = {
  moveIn: (input: z.input<typeof moveInSchema>) =>
    send<AssignmentResult>("room-assignments", input),
  previewTransfer: (id: string, input: z.input<typeof transferPreviewSchema>) =>
    send<TransferPreview>(one(id, "transfer/preview"), input),
  transfer: (id: string, input: z.input<typeof transferSchema>) =>
    send<AssignmentResult>(one(id, "transfer"), input),
  maintenance: (roomId: string, maintenance: boolean) =>
    send(
      `rooms/${encodeURIComponent(roomId)}/maintenance`,
      { maintenance },
      "PATCH",
    ),
  contract: (id: string) =>
    request<ContractDetail>("contracts/" + encodeURIComponent(id)),
};

// The message for a failed request.
export function assignmentErrorKey(error: Error) {
  switch (error.message) {
    case "ROOM_OCCUPIED":
      return "asnErrorOccupied";
    case "ROOM_MAINTENANCE":
      return "asnErrorMaintenance";
    case "ROOM_TOO_SMALL":
      return "asnErrorTooSmall";
    case "INVALID_INPUT":
      return "conErrorInvalid";
    case "FORBIDDEN":
    case "NOT_FOUND":
      return "conErrorDenied";
    case "CONFLICT":
      return "conErrorConflict";
    default:
      return "conErrorFailed";
  }
}
