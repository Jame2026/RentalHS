import type {
  LedgerEntryDetail,
  LedgerFilters,
  LedgerPage,
  LedgerSummary,
  RecordPaymentInput,
  RecordPaymentResult,
} from "../types/tenant-ledger.types";
import { filterQuery } from "../utils/ledger-format";

// Status 0 means the request never reached the server.
export class LedgerApiError extends Error {
  constructor(readonly status: number) {
    super("Ledger request failed: " + status);
    this.name = "LedgerApiError";
  }
}

async function call(path: string, init?: RequestInit) {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new LedgerApiError(0);
  }
  if (!response.ok) throw new LedgerApiError(response.status);
  return response;
}

const base = (tenantId: string) =>
  `/api/v1/tenants/${encodeURIComponent(tenantId)}/ledger`;

export const ledgerApi = {
  summary: async (tenantId: string, filters: Partial<LedgerFilters>) =>
    (await (
      await call(
        `${base(tenantId)}/summary?${filterQuery(filters, { paging: false })}`,
      )
    ).json()) as LedgerSummary,
  page: async (tenantId: string, filters: LedgerFilters) => {
    const query = filterQuery(filters, { paging: false });
    query.set("page", String(filters.page));
    query.set("limit", String(filters.limit));
    return (await (
      await call(`${base(tenantId)}?${query}`)
    ).json()) as LedgerPage;
  },
  entry: async (tenantId: string, entryId: string) =>
    (await (
      await call(`${base(tenantId)}/${encodeURIComponent(entryId)}`)
    ).json()) as LedgerEntryDetail,
  csv: async (
    tenantId: string,
    filters: Partial<LedgerFilters>,
    locale: string,
  ) => {
    const query = filterQuery(filters, { paging: false });
    query.set("locale", locale);
    const response = await call(`${base(tenantId)}/export/csv?${query}`);
    const name =
      /filename="([^"]+)"/.exec(
        response.headers.get("Content-Disposition") ?? "",
      )?.[1] ?? "tenant-ledger.csv";
    return { blob: await response.blob(), name };
  },
  printUrl: (
    tenantId: string,
    filters: Partial<LedgerFilters>,
    locale: string,
  ) =>
    `/${locale}/tenants/${encodeURIComponent(tenantId)}/ledger/print?${filterQuery(filters, { paging: false })}`,
  pdfUrl: (
    tenantId: string,
    filters: Partial<LedgerFilters>,
    locale: string,
  ) => {
    const query = filterQuery(filters, { paging: false });
    query.set("locale", locale);
    return `${base(tenantId)}/export/pdf?${query}`;
  },
  recordPayment: async (input: RecordPaymentInput) =>
    (await (
      await call("/api/v1/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      })
    ).json()) as RecordPaymentResult,
};
