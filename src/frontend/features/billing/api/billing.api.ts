import type {
  AutomationView,
  BillingContractsResponse,
  BillingHistoryEntry,
  BillingPreview,
  BillingResult,
  BillingSummary,
  OverduePreview,
  OverdueResult,
} from "../types/billing.types";
import type { AutomationSettings } from "@/shared/schemas/billing.schema";

// Status 0 means the request never reached the server.
export class BillingApiError extends Error {
  constructor(readonly status: number) {
    super("Billing request failed: " + status);
    this.name = "BillingApiError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    });
  } catch {
    throw new BillingApiError(0);
  }
  if (!response.ok) throw new BillingApiError(response.status);
  return (await response.json()) as T;
}

const query = (period: string, propertyId: string) =>
  new URLSearchParams({ period, ...(propertyId ? { propertyId } : {}) });

const send = (body: unknown, method = "POST") => ({
  method,
  body: JSON.stringify(body),
});

export const billingApi = {
  contracts: (period: string, propertyId: string) =>
    request<BillingContractsResponse>(
      "/api/v1/billing/contracts?" + query(period, propertyId),
    ),
  summary: (period: string, propertyId: string) =>
    request<BillingSummary>(
      "/api/v1/billing/summary?" + query(period, propertyId),
    ),
  preview: (period: string, propertyId: string, contractIds: string[]) =>
    request<BillingPreview>(
      "/api/v1/billing/preview",
      send({ period, propertyId: propertyId || undefined, contractIds }),
    ),
  generate: (
    period: string,
    propertyId: string,
    contracts: { id: string; expectedTotalMinor: string }[],
  ) =>
    request<BillingResult>(
      "/api/v1/billing/generate",
      send({ period, propertyId: propertyId || undefined, contracts }),
    ),
  history: (propertyId: string) =>
    request<BillingHistoryEntry[]>(
      "/api/v1/billing/history" +
        (propertyId ? "?propertyId=" + encodeURIComponent(propertyId) : ""),
    ),
  overduePreview: (propertyId: string) =>
    request<OverduePreview>(
      "/api/v1/billing/overdue/preview",
      send({ propertyId: propertyId || undefined }),
    ),
  overdueApply: (propertyId: string, invoiceIds: string[]) =>
    request<OverdueResult>(
      "/api/v1/billing/overdue/apply",
      send({ propertyId: propertyId || undefined, invoiceIds }),
    ),
  automation: () => request<AutomationView>("/api/v1/billing/automation"),
  updateAutomation: (settings: AutomationSettings) =>
    request<AutomationView>(
      "/api/v1/billing/automation",
      send(settings, "PATCH"),
    ),
};
