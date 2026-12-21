import type { z } from "zod";
import type {
  addOccupantSchema,
  agreementTermsSchema,
  checkoutPreviewSchema,
  checkoutSchema,
  contractTermsSchema,
  editOccupantSchema,
  EmailAgreementInput,
  renewContractSchema,
  settleContractDepositSchema,
} from "@/shared/schemas/contract.schema";
import type {
  AgreementEmailResult,
  AgreementTerms,
  CheckoutPreview,
  ContractActionResult,
  ContractInvoicePreview,
} from "@/shared/types/contract.types";
import { apiClient } from "@/frontend/lib/api-client";

const base = "/api/v1/contracts";
const url = (id: string, rest = "") =>
  `${base}/${encodeURIComponent(id)}${rest}`;

async function read<T>(path: string) {
  const response = await fetch(path);
  if (!response.ok) throw new Error("HTTP " + response.status);
  return (await response.json()) as T;
}

async function send<T = ContractActionResult>(
  path: string,
  data: unknown,
  method: "POST" | "PATCH" = "POST",
) {
  return (await (await apiClient(path, data, method)).json()) as T;
}

const occupant = (id: string, occupantId: string, rest = "") =>
  url(id, `/occupants/${encodeURIComponent(occupantId)}${rest}`);

export const contractsApi = {
  update: (id: string, input: z.input<typeof contractTermsSchema>) =>
    send(url(id), input, "PATCH"),
  capacity: (id: string, capacity: number | null) =>
    send(url(id, "/capacity"), { capacity }, "PATCH"),
  renew: (id: string, input: z.input<typeof renewContractSchema>) =>
    send(url(id, "/renew"), input),
  addOccupant: (id: string, input: z.input<typeof addOccupantSchema>) =>
    send(url(id, "/occupants"), input),
  editOccupant: (
    id: string,
    occupantId: string,
    input: z.input<typeof editOccupantSchema>,
  ) => send(occupant(id, occupantId), input, "PATCH"),
  moveOut: (id: string, occupantId: string, date: string) =>
    send(occupant(id, occupantId, "/move-out"), { date }),
  revealId: (id: string, occupantId: string) =>
    send<{ idNumber: string }>(occupant(id, occupantId, "/reveal-id"), {}),
  invoicePreview: (id: string, period: string) =>
    read<ContractInvoicePreview>(url(id, "/invoices?period=" + period)),
  createInvoice: (id: string, period: string, expectedTotalMinor: string) =>
    send(url(id, "/invoices"), { period, expectedTotalMinor }),
  settle: (id: string, input: z.input<typeof settleContractDepositSchema>) =>
    send(url(id, "/deposit"), input),
  previewCheckout: (id: string, input: z.input<typeof checkoutPreviewSchema>) =>
    send<CheckoutPreview>(url(id, "/checkout/preview"), input),
  checkout: (id: string, input: z.input<typeof checkoutSchema>) =>
    send(url(id, "/checkout"), input),
  email: (id: string, input: EmailAgreementInput) =>
    send<AgreementEmailResult>(url(id, "/email"), input),
  terms: () => read<AgreementTerms>(base + "/terms"),
  saveTerms: (input: z.input<typeof agreementTermsSchema>) =>
    send(base + "/terms", input, "PATCH"),
  upload: async (id: string, file: File, requestKey: string) => {
    const form = new FormData();
    form.set("requestKey", requestKey);
    form.set("file", file);
    const response = await fetch(url(id, "/documents"), {
      method: "POST",
      body: form,
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return (await response.json()) as ContractActionResult;
  },
  documentUrl: (id: string, documentId: string, download = false) =>
    url(
      id,
      `/documents/${encodeURIComponent(documentId)}${download ? "?download=1" : ""}`,
    ),
};

// The message to show for a failed request. A form can say what a conflict
// means there.
export function contractErrorKey(error: Error, conflict = "conErrorConflict") {
  switch (error.message) {
    case "HTTP 400":
      return "conErrorInvalid";
    case "HTTP 403":
    case "HTTP 404":
      return "conErrorDenied";
    case "HTTP 409":
      return conflict;
    default:
      return "conErrorFailed";
  }
}
