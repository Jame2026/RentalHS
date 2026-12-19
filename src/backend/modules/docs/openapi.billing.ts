import { z } from "zod";
import {
  automationSchema,
  billingGenerateSchema,
  billingPreviewSchema,
  overdueApplySchema,
  overduePreviewSchema,
} from "@/shared/schemas/billing.schema";
import type { ErrorCode } from "../../errors/error-codes";

// G13 billing endpoints. Request bodies come from the Zod schemas the server
// validates with, so this contract cannot drift from the handlers.

type ErrorResponse = (codes: ErrorCode[], description: string) => object;

const body = (schema: z.ZodType, example: unknown) => ({
  required: true,
  content: {
    "application/json": {
      schema: z.toJSONSchema(schema, { io: "input" }),
      example,
    },
  },
});

const ok = (description: string) => ({
  description,
  content: { "application/json": { schema: { type: "object" } } },
});

const query = [
  {
    name: "period",
    in: "query",
    required: true,
    schema: { type: "string", pattern: "^20\\d{2}-(0[1-9]|1[0-2])$" },
    example: "2026-11",
  },
  {
    name: "propertyId",
    in: "query",
    required: false,
    schema: { type: "string" },
    description: "Narrow to one property. Omit for every permitted property.",
  },
];

const money =
  "Amounts are strings of minor units: USD cents or whole riel. Totals are grouped by currency and never added across currencies.";

export function billingPaths(error: ErrorResponse) {
  const common = (permission: string) => ({
    tags: ["Billing"],
    security: [{ sessionCookie: [] }],
    "x-permission": permission,
  });
  const denied = {
    "401": error(["UNAUTHENTICATED"], "No active session"),
    "403": error(["FORBIDDEN"], "The permission is held in no property"),
    "404": error(
      ["NOT_FOUND"],
      "Property or record outside the caller's scope",
    ),
  };
  const invalid = {
    "400": error(["INVALID_INPUT"], "Invalid period or body"),
    "415": error(["UNSUPPORTED_MEDIA"], "Body is not application/json"),
  };
  return {
    "/api/v1/billing/summary": {
      get: {
        ...common("invoices:read"),
        summary: "Invoice summary for a period",
        description: `Issued count, billed, collected (confirmed allocations) and outstanding. ${money}`,
        parameters: query,
        responses: { "200": ok("Summary"), ...denied, "400": invalid["400"] },
      },
    },
    "/api/v1/billing/contracts": {
      get: {
        ...common("invoices:read"),
        summary: "Billable contracts with calculated charges",
        description: `Contracts overlapping the period, with status unbilled, billed, missingReadings or incomplete, and the issues behind it. ${money}`,
        parameters: query,
        responses: { "200": ok("Contracts"), ...denied, "400": invalid["400"] },
      },
    },
    "/api/v1/billing/preview": {
      post: {
        ...common("invoices:read"),
        summary: "Calculate statements without saving",
        requestBody: body(billingPreviewSchema, {
          period: "2026-11",
          contractIds: ["contract-id"],
        }),
        responses: { "200": ok("Preview with totals"), ...denied, ...invalid },
      },
    },
    "/api/v1/billing/generate": {
      post: {
        ...common("invoices:generate"),
        summary: "Generate monthly invoices",
        description:
          "One transaction per contract. Each contract is locked, recalculated and compared with expectedTotalMinor from the preview; a moved amount is skipped as changed. A unique index allows one regular invoice per contract and month, so repeats return alreadyBilled.",
        requestBody: body(billingGenerateSchema, {
          period: "2026-11",
          contracts: [{ id: "contract-id", expectedTotalMinor: "16850" }],
        }),
        responses: {
          "200": ok("Outcome per contract and counts"),
          ...denied,
          ...invalid,
        },
      },
    },
    "/api/v1/billing/history": {
      get: {
        ...common("invoices:read"),
        summary: "Recent billing runs",
        parameters: [query[1]],
        responses: { "200": ok("Runs, newest first"), ...denied },
      },
    },
    "/api/v1/billing/overdue/preview": {
      post: {
        ...common("penalties:apply"),
        summary: "Preview overdue invoices and penalties",
        description:
          "Penalties use the approved rule stored in settings under billing.penalty. Without one, rule is null and no penalty is calculated.",
        requestBody: body(overduePreviewSchema, {}),
        responses: { "200": ok("Overdue rows"), ...denied, ...invalid },
      },
    },
    "/api/v1/billing/overdue/apply": {
      post: {
        ...common("penalties:apply"),
        summary: "Apply penalties",
        description:
          "Adds at most one penalty line per invoice and month, updates the total and writes an audit event in one transaction.",
        requestBody: body(overdueApplySchema, { invoiceIds: ["invoice-id"] }),
        responses: {
          "200": ok("Applied and skipped counts"),
          ...denied,
          ...invalid,
          "409": error(["CONFLICT"], "No approved penalty rule"),
        },
      },
    },
    "/api/v1/billing/automation": {
      get: {
        ...common("invoices:read"),
        summary: "Automation settings",
        responses: { "200": ok("Settings and next run"), ...denied },
      },
      patch: {
        ...common("billing:configure"),
        summary: "Change automation settings",
        description: "Owners only. Off until explicitly enabled.",
        requestBody: body(automationSchema, {
          enabled: false,
          day: 1,
          time: "08:00",
        }),
        responses: { "200": ok("Saved settings"), ...denied, ...invalid },
      },
    },
    "/api/v1/invoices/{id}/pdf": {
      get: {
        ...common("invoices:read"),
        summary: "Download a stored invoice as PDF",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": { description: "PDF", content: { "application/pdf": {} } },
          ...denied,
        },
      },
    },
  };
}
