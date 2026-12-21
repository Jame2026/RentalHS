import { z } from "zod";
import {
  applyDepositSchema,
  depositReasonSchema,
  forfeitDepositSchema,
  recordDepositSchema,
  refundDepositSchema,
} from "@/shared/schemas/deposit.schema";
import { depositStatuses } from "@/shared/types/deposit.types";
import type { ErrorCode } from "../../errors/error-codes";

type ErrorResponse = (codes: ErrorCode[], description: string) => object;

const id = (name: string, description: string) => ({
  name,
  in: "path",
  required: true,
  schema: { type: "string" },
  description,
});
const query = (name: string, schema: object, description: string) => ({
  name,
  in: "query",
  required: false,
  schema,
  description,
});

export function depositPaths(error: ErrorResponse) {
  const common = (permission: string) => ({
    tags: ["Security deposits"],
    security: [{ sessionCookie: [] }],
    "x-permission": permission,
  });
  const ok = (description: string) => ({
    description,
    content: { "application/json": { schema: { type: "object" } } },
  });
  const denied = {
    "400": error(["INVALID_INPUT"], "Invalid fields, amount or date"),
    "401": error(["UNAUTHENTICATED"], "No active session"),
    "403": error(["FORBIDDEN"], "The permission is held in no property"),
    "404": error(["NOT_FOUND"], "Record outside the caller's properties"),
  };
  const write = (
    summary: string,
    description: string,
    schema: z.ZodType,
    conflict: string,
    parameters: object[] = [id("id", "Deposit ID")],
  ) => ({
    post: {
      ...common("payments:record"),
      summary,
      description: `${description} Resending the same requestKey returns the first result with 200 and duplicate: true.`,
      parameters,
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: z.toJSONSchema(schema, { io: "input" }),
          },
        },
      },
      responses: {
        "201": ok("Saved"),
        "200": ok("Same request key: the first result"),
        ...denied,
        "409": error(["CONFLICT"], conflict),
        "415": error(["UNSUPPORTED_MEDIA"], "Body is not application/json"),
      },
    },
  });
  const settled = "Amount above the remaining balance";
  return {
    "/api/v1/deposits": {
      get: {
        ...common("invoices:read"),
        summary: "Deposits with settled totals, and totals of all deposits",
        description:
          "Newest received first. summary covers every deposit in scope, whatever the filters. Amounts are strings of minor units and currencies stay apart.",
        parameters: [
          query("q", { type: "string", maxLength: 80 }, "Tenant name or phone"),
          query(
            "status",
            { type: "string", enum: depositStatuses },
            "Derived status",
          ),
          query("page", { type: "integer", minimum: 1, default: 1 }, "Page"),
          query(
            "limit",
            { type: "integer", enum: [10, 25, 50, 100], default: 10 },
            "Rows per page",
          ),
        ],
        responses: { "200": ok("Deposit page"), ...denied },
      },
      ...write(
        "Record a deposit received",
        "The currency comes from the contract. A deposit is owed back to the tenant and is not income.",
        recordDepositSchema,
        "Contract is not active, or the request key was used for another deposit",
        [],
      ),
    },
    "/api/v1/deposits/contracts": {
      get: {
        ...common("payments:record"),
        summary: "Active contracts a deposit can be recorded for",
        responses: { "200": ok("Contracts"), ...denied },
      },
    },
    "/api/v1/deposits/{id}": {
      get: {
        ...common("invoices:read"),
        summary: "One deposit with its history and payable invoices",
        parameters: [id("id", "Deposit ID")],
        responses: { "200": ok("Deposit"), ...denied },
      },
    },
    "/api/v1/deposits/{id}/apply": write(
      "Apply to an unpaid invoice of the same contract",
      "Records a security_deposit payment on the invoice. It pays the invoice but is left out of the collected total.",
      applyDepositSchema,
      settled + ", or above the invoice's unpaid balance",
    ),
    "/api/v1/deposits/{id}/refund": write(
      "Refund to the tenant",
      "Lowers the held amount and leaves the rent balance unchanged.",
      refundDepositSchema,
      settled,
    ),
    "/api/v1/deposits/{id}/forfeit": write(
      "Keep part of the deposit, with a reason",
      "Lowers the held amount and leaves the rent balance unchanged.",
      forfeitDepositSchema,
      settled,
    ),
    "/api/v1/deposits/{id}/void": write(
      "Cancel a deposit recorded by mistake",
      "Allowed only while nothing is settled. It is final.",
      depositReasonSchema,
      "Part of the deposit is settled, or it is already voided",
    ),
    "/api/v1/deposits/{id}/transactions/{transactionId}/reverse": write(
      "Reverse one settlement in full",
      "Adds a linked entry. Reversing an applied amount also cancels its payment and reopens the invoice.",
      depositReasonSchema,
      "Already reversed, or the entry is itself a reversal or a void",
      [id("id", "Deposit ID"), id("transactionId", "Transaction ID")],
    ),
  };
}
