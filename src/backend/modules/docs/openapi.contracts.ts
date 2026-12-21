import { z } from "zod";
import {
  addOccupantSchema,
  agreementTermsSchema,
  capacitySchema,
  checkoutPreviewSchema,
  checkoutSchema,
  contractInvoiceSchema,
  contractTermsSchema,
  editOccupantSchema,
  emailAgreementSchema,
  moveOutSchema,
  renewContractSchema,
  settleContractDepositSchema,
} from "@/shared/schemas/contract.schema";
import { contractStates } from "@/shared/types/contract.types";
import type { ErrorCode } from "../../errors/error-codes";

type ErrorResponse = (codes: ErrorCode[], description: string) => object;

const path = (name: string, description: string) => ({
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
const contract = path("id", "Contract ID");
const occupant = path("occupantId", "Occupant ID");
const ok = (description: string) => ({
  description,
  content: { "application/json": { schema: { type: "object" } } },
});
const file = (description: string, ...types: string[]) => ({
  description,
  content: Object.fromEntries(
    types.map((type) => [
      type,
      { schema: { type: "string", format: "binary" } },
    ]),
  ),
});

export function contractPaths(error: ErrorResponse) {
  const common = (permission: string) => ({
    tags: ["Contracts"],
    security: [{ sessionCookie: [] }],
    "x-permission": permission,
  });
  const denied = {
    "400": error(["INVALID_INPUT"], "Invalid fields, amount or date"),
    "401": error(["UNAUTHENTICATED"], "No active session"),
    "403": error(["FORBIDDEN"], "The permission is held in no property"),
    "404": error(["NOT_FOUND"], "Record outside the caller's properties"),
  };
  const read = (
    permission: string,
    summary: string,
    parameters: object[] = [contract],
    response: object = ok("Result"),
  ) => ({
    get: {
      ...common(permission),
      summary,
      parameters,
      responses: { "200": response, ...denied },
    },
  });
  const write = (
    method: "post" | "patch",
    permission: string,
    summary: string,
    schema: z.ZodType,
    conflict: string,
    parameters: object[] = [contract],
  ) => ({
    [method]: {
      ...common(permission),
      summary,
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
        "200": ok("Done, or the first result of a repeated request key"),
        ...(method === "post" ? { "201": ok("Saved") } : {}),
        ...denied,
        "409": error(["CONFLICT"], conflict),
        "415": error(["UNSUPPORTED_MEDIA"], "Body is not application/json"),
      },
    },
  });
  const base = "/api/v1/contracts";
  const money = "contracts:manage and payments:record";
  return {
    [base]: read("contracts:read", "Contracts, newest start first", [
      query("q", { type: "string", maxLength: 80 }, "Tenant or room"),
      query("state", { type: "string", enum: contractStates }, "Shown status"),
      query("page", { type: "integer", minimum: 1, default: 1 }, "Page"),
      query(
        "limit",
        { type: "integer", enum: [10, 25, 50, 100], default: 10 },
        "Rows per page",
      ),
    ]),
    [base + "/terms"]: {
      ...read("contracts:read", "Agreement terms in both languages", []),
      ...write(
        "patch",
        "billing:configure",
        "Replace the agreement terms",
        agreementTermsSchema,
        "Not used",
        [],
      ),
    },
    [base + "/{id}"]: {
      ...read(
        "contracts:read",
        "One contract with occupants, files, deposit and unpaid invoices",
      ),
      ...write(
        "patch",
        "contracts:manage",
        "Change the terms used by months not billed yet",
        contractTermsSchema,
        "Changed since it was read, or the dates overlap another contract",
      ),
    },
    [base + "/{id}/capacity"]: write(
      "patch",
      "contracts:manage",
      "Set how many people the room allows",
      capacitySchema,
      "The contract has ended",
    ),
    [base + "/{id}/renew"]: write(
      "post",
      "contracts:manage",
      "Create the contract that follows this one",
      renewContractSchema,
      "Already renewed, not active, or the room is taken on those dates",
    ),
    [base + "/{id}/occupants"]: write(
      "post",
      "contracts:manage",
      "Add an occupant",
      addOccupantSchema,
      "The room is full or the contract has ended",
    ),
    [base + "/{id}/occupants/{occupantId}"]: write(
      "patch",
      "contracts:manage",
      "Edit an occupant. An empty idNumber keeps the saved one",
      editOccupantSchema,
      "The contract has ended",
      [contract, occupant],
    ),
    [base + "/{id}/occupants/{occupantId}/move-out"]: write(
      "post",
      "contracts:manage",
      "Close an occupant's stay and keep the record",
      moveOutSchema,
      "Already moved out, or this is the tenant, who leaves by checkout",
      [contract, occupant],
    ),
    [base + "/{id}/occupants/{occupantId}/reveal-id"]: write(
      "post",
      "identity:read",
      "Show one full ID number. Each call is recorded",
      z.strictObject({}),
      "Not used",
      [contract, occupant],
    ),
    [base + "/{id}/invoices"]: {
      ...read("invoices:generate", "Preview one month's invoice", [
        contract,
        {
          ...query("period", { type: "string" }, "Month as YYYY-MM"),
          required: true,
        },
      ]),
      ...write(
        "post",
        "invoices:generate",
        "Create one month's invoice",
        contractInvoiceSchema,
        "Already billed, a reading is missing, or the total changed",
      ),
    },
    [base + "/{id}/deposit"]: write(
      "post",
      money,
      "Settle the whole held deposit, oldest invoice first",
      settleContractDepositSchema,
      "Nothing is held, or the amounts differ from those confirmed",
    ),
    [base + "/{id}/checkout/preview"]: write(
      "post",
      money,
      "Work out a checkout without saving anything",
      checkoutPreviewSchema,
      "The contract is not active",
    ),
    [base + "/{id}/checkout"]: write(
      "post",
      money,
      "End the contract, bill, settle and free the room in one transaction",
      checkoutSchema,
      "Not active, something is missing, or the totals differ from those confirmed",
    ),
    [base + "/{id}/documents"]: {
      post: {
        ...common("contracts:manage"),
        summary: "Upload a signed copy: PDF, JPG or PNG up to 10 MB",
        parameters: [contract],
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                required: ["file", "requestKey"],
                properties: {
                  file: { type: "string", format: "binary" },
                  requestKey: { type: "string", format: "uuid" },
                },
              },
            },
          },
        },
        responses: {
          "201": ok("Saved; the previous copy is kept"),
          "200": ok("Same request key: the first result"),
          ...denied,
          "415": error(["UNSUPPORTED_MEDIA"], "Not multipart/form-data"),
        },
      },
    },
    [base + "/{id}/documents/{documentId}"]: read(
      "contracts:read",
      "Open a signed copy",
      [
        contract,
        path("documentId", "Document ID"),
        query("download", { type: "string" }, "Any value downloads the file"),
      ],
      file("The file", "application/pdf", "image/jpeg", "image/png"),
    ),
    [base + "/{id}/agreement"]: read(
      "contracts:read",
      "The agreement as a PDF",
      [
        contract,
        query(
          "language",
          { type: "string", enum: ["km", "en"], default: "km" },
          "Agreement language",
        ),
      ],
      file("PDF", "application/pdf"),
    ),
    [base + "/{id}/email"]: write(
      "post",
      "contracts:manage",
      "Email the agreement to the tenant",
      emailAgreementSchema,
      "No mail server, or the address is not the tenant's",
    ),
  };
}
