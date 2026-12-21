import type {
  DepositReasonInput,
  DepositSettlement,
  RecordDepositInput,
} from "@/shared/schemas/deposit.schema";
import type {
  DepositActionResult,
  DepositContract,
  DepositDetail,
} from "@/shared/types/deposit.types";
import { apiClient } from "@/frontend/lib/api-client";

const base = "/api/v1/deposits";
const url = (id: string) => `${base}/${encodeURIComponent(id)}`;

async function read<T>(path: string) {
  const response = await fetch(path);
  if (!response.ok) throw new Error("HTTP " + response.status);
  return (await response.json()) as T;
}

async function send(path: string, data: unknown) {
  return (await (await apiClient(path, data)).json()) as DepositActionResult;
}

const actions = {
  applied: "apply",
  refunded: "refund",
  forfeited: "forfeit",
  voided: "void",
} as const;

export const depositKeys = {
  detail: (id: string) => ["deposits", id] as const,
  contracts: ["deposits", "contracts"] as const,
};

export const depositsApi = {
  detail: (id: string) => read<DepositDetail>(url(id)),
  contracts: () => read<DepositContract[]>(base + "/contracts"),
  record: (input: RecordDepositInput) => send(base, input),
  settle: (id: string, { type, ...input }: DepositSettlement) =>
    send(`${url(id)}/${actions[type]}`, input),
  reverse: (id: string, transactionId: string, input: DepositReasonInput) =>
    send(
      `${url(id)}/transactions/${encodeURIComponent(transactionId)}/reverse`,
      input,
    ),
};

// The message to show for a failed request.
export function depositErrorKey(error: Error) {
  switch (error.message) {
    case "HTTP 400":
      return "depErrorInvalid";
    case "HTTP 403":
    case "HTTP 404":
      return "depErrorDenied";
    case "HTTP 409":
      return "depErrorConflict";
    default:
      return "depErrorFailed";
  }
}
