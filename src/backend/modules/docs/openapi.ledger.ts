import { z } from "zod";
import { recordPaymentSchema } from "@/shared/schemas/tenant-ledger.schema";
import type { ErrorCode } from "../../errors/error-codes";

// Tenant ledger and payment endpoints. There is deliberately no endpoint to
// create ledger entries: they are posted by invoices, payments and deposits.

type ErrorResponse = (codes: ErrorCode[], description: string) => object;

const path = (name: string, description: string) => ({
  name,
  in: "path",
  required: true,
  schema: { type: "string" },
  description,
});
const optional = (name: string, schema: object, description: string) => ({
  name,
  in: "query",
  required: false,
  schema,
  description,
});
const filters = [
  path("id", "Tenant ID"),
  optional(
    "from",
    { type: "string", format: "date" },
    "First day, inclusive (Phnom Penh)",
  ),
  optional("to", { type: "string", format: "date" }, "Last day, inclusive"),
  optional(
    "currency",
    { type: "string", enum: ["USD", "KHR"] },
    "Defaults to the tenant's most used currency",
  ),
  optional(
    "propertyId",
    { type: "string" },
    "Narrow to one permitted property",
  ),
  optional("contractId", { type: "string" }, "Narrow to one contract"),
];
const locale = optional(
  "locale",
  { type: "string", enum: ["en", "km"] },
  "Language of labels; default km",
);
const money =
  "Amounts are strings of minor units (USD cents, whole riel). Positive balances are owed by the tenant; negative balances are advance credit.";

export function ledgerPaths(error: ErrorResponse) {
  const common = (permission: string) => ({
    tags: ["Tenant ledger"],
    security: [{ sessionCookie: [] }],
    "x-permission": permission,
  });
  const denied = {
    "400": error(["INVALID_INPUT"], "Invalid dates (from after to) or paging"),
    "401": error(["UNAUTHENTICATED"], "No active session"),
    "403": error(["FORBIDDEN"], "The permission is held in no property"),
    "404": error(
      ["NOT_FOUND"],
      "Tenant or entry outside the caller's properties",
    ),
  };
  const ok = (description: string, type = "application/json") => ({
    description,
    content: {
      [type]: {
        schema:
          type === "application/json"
            ? { type: "object" }
            : { type: "string", format: "binary" },
      },
    },
  });
  return {
    "/api/v1/tenants/{id}/ledger": {
      get: {
        ...common("invoices:read"),
        summary: "Paginated ledger entries with running balances",
        description: `Ordered by date, posting sequence and ID. The first row of every page carries the balance from earlier rows. ${money}`,
        parameters: [
          ...filters,
          optional(
            "page",
            { type: "integer", minimum: 1, default: 1 },
            "Page number",
          ),
          optional(
            "limit",
            { type: "integer", enum: [10, 25, 50, 100], default: 25 },
            "Rows per page",
          ),
        ],
        responses: { "200": ok("Ledger page"), ...denied },
      },
    },
    "/api/v1/tenants/{id}/ledger/summary": {
      get: {
        ...common("invoices:read"),
        summary: "Opening, debits, credits, ending balance and held deposit",
        description: `Totals cover every matching entry. The refundable deposit is reported separately and is never spendable credit. ${money}`,
        parameters: filters,
        responses: { "200": ok("Summary"), ...denied },
      },
    },
    "/api/v1/tenants/{id}/ledger/{entryId}": {
      get: {
        ...common("invoices:read"),
        summary: "One entry with its previous and running balance",
        parameters: [
          path("id", "Tenant ID"),
          path("entryId", "Ledger entry ID"),
        ],
        responses: { "200": ok("Entry"), ...denied },
      },
    },
    "/api/v1/tenants/{id}/ledger/export/csv": {
      get: {
        ...common("invoices:read"),
        summary: "Every filtered entry as UTF-8 CSV with BOM",
        description:
          "ISO dates, plain decimal amounts, formula-safe text cells. Audited.",
        parameters: [...filters, locale],
        responses: { "200": ok("CSV file", "text/csv"), ...denied },
      },
    },
    "/api/v1/tenants/{id}/ledger/export/pdf": {
      get: {
        ...common("invoices:read"),
        summary: "A4 landscape account statement",
        parameters: [...filters, locale],
        responses: { "200": ok("PDF file", "application/pdf"), ...denied },
      },
    },
    "/api/v1/payments": {
      post: {
        ...common("payments:record"),
        summary: "Record a confirmed payment for a tenant",
        description:
          "Allocates to unpaid invoices in the same currency, oldest first (or to invoiceIds), issues a receipt and posts the ledger credit in one transaction. Any remainder becomes advance credit. Resending the same requestKey returns the first payment with 200 and duplicate: true.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: z.toJSONSchema(recordPaymentSchema, { io: "input" }),
              example: {
                tenantId: "tenant-id",
                amount: "48.50",
                currency: "USD",
                method: "khqr",
                date: "2026-12-05",
                requestKey: "6f1c1d1e-2a3b-4c5d-8e9f-001122334455",
              },
            },
          },
        },
        responses: {
          "201": ok("Payment recorded"),
          "200": ok("Same request key: the first payment"),
          ...denied,
          "409": error(
            ["CONFLICT"],
            "Provider reference already used, or an invoice is not payable",
          ),
          "415": error(["UNSUPPORTED_MEDIA"], "Body is not application/json"),
        },
      },
    },
  };
}
