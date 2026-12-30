import type {
  AgreementDraftInput,
  UpdateAgreementTenantInput,
  UpdateContractAgreementInput,
} from "@/shared/schemas/agreement.schema";
import type {
  AgreementTemplateView,
  ContractAgreementView,
} from "@/shared/types/agreement.types";

export type AgreementTemplatesResponse = {
  draft: AgreementTemplateView | null;
  versions: AgreementTemplateView[];
  canEdit: boolean;
};

const base = "/api/v1/agreement-template";
const recordUrl = (contractId: string, rest = "") =>
  `/api/v1/contracts/${encodeURIComponent(contractId)}/agreement-record${rest}`;

export const agreementsApi = {
  templates: async (): Promise<AgreementTemplatesResponse> => {
    const response = await fetch(base);
    if (!response.ok) throw new Error("HTTP " + response.status);
    return (await response.json()) as AgreementTemplatesResponse;
  },
  saveDraft: async (
    input: AgreementDraftInput,
  ): Promise<AgreementTemplateView> => {
    const response = await fetch(base + "/draft", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return (await response.json()) as AgreementTemplateView;
  },
  publish: async (): Promise<AgreementTemplateView> => {
    const response = await fetch(base + "/publish", {
      method: "POST",
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return (await response.json()) as AgreementTemplateView;
  },
  getRecord: async (
    contractId: string,
  ): Promise<ContractAgreementView | null> => {
    const response = await fetch(recordUrl(contractId));
    if (!response.ok) throw new Error("HTTP " + response.status);
    return (await response.json()) as ContractAgreementView | null;
  },
  createRecord: async (
    contractId: string,
    minStayMonths?: number,
  ): Promise<ContractAgreementView> => {
    const response = await fetch(recordUrl(contractId), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        minStayMonths !== undefined ? { minStayMonths } : {},
      ),
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return (await response.json()) as ContractAgreementView;
  },
  updateRecord: async (
    contractId: string,
    input: UpdateContractAgreementInput,
  ): Promise<ContractAgreementView> => {
    const response = await fetch(recordUrl(contractId), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return (await response.json()) as ContractAgreementView;
  },
  refreshRecord: async (
    contractId: string,
  ): Promise<ContractAgreementView> => {
    const response = await fetch(recordUrl(contractId, "/refresh"), {
      method: "POST",
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return (await response.json()) as ContractAgreementView;
  },
  updateTenant: async (
    contractId: string,
    input: UpdateAgreementTenantInput,
  ): Promise<ContractAgreementView> => {
    const response = await fetch(recordUrl(contractId, "/tenant"), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return (await response.json()) as ContractAgreementView;
  },
  uploadFile: async (
    contractId: string,
    file: File,
  ): Promise<{ key: string; agreement: ContractAgreementView }> => {
    const form = new FormData();
    form.set("file", file);
    const response = await fetch(recordUrl(contractId, "/files"), {
      method: "POST",
      body: form,
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return (await response.json()) as {
      key: string;
      agreement: ContractAgreementView;
    };
  },
  fileUrl: (contractId: string, key: string) =>
    recordUrl(contractId, `/files?key=${encodeURIComponent(key)}`),
  removeRecord: async (contractId: string): Promise<{ deleted: true }> => {
    const response = await fetch(recordUrl(contractId), { method: "DELETE" });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return (await response.json()) as { deleted: true };
  },
  docUrl: (contractId: string, language: "km" | "en" = "km") =>
    recordUrl(contractId, `/doc?language=${language}`),
  pdfUrl: (contractId: string, language: "km" | "en" = "km") =>
    recordUrl(contractId, `/pdf?language=${language}`),
};
