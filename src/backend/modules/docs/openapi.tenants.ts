import { z } from "zod";
import { tenantRegistrationSchema } from "@/shared/schemas/tenant-registration.schema";
import { tenantProfileSchema } from "@/shared/schemas/tenant-profile.schema";
import type { ErrorCode } from "../../errors/error-codes";

type ErrorResponse = (codes: ErrorCode[], description: string) => object;

export function tenantPaths(error: ErrorResponse) {
  return {
    "/api/v1/tenants/photos/{tenantId}": {
      get: {
        tags: ["Tenants"],
        security: [{ sessionCookie: [] }],
        "x-permission": "tenants:read",
        summary: "Get a tenant's photo",
        parameters: [
          {
            name: "tenantId",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": {
            description: "The photo",
            content: { "image/jpeg": {}, "image/png": {} },
          },
          "401": error(["UNAUTHENTICATED"], "No active session"),
          "403": error(["FORBIDDEN"], "Permission missing"),
          "404": error(["NOT_FOUND"], "No photo in a permitted property"),
        },
      },
    },
    "/api/v1/tenants/{id}/profile": {
      patch: {
        tags: ["Tenants"],
        security: [{ sessionCookie: [] }],
        "x-permission": "tenants:update",
        summary: "Edit the personal details of a room's tenant",
        description:
          "Birth date and ID number also need contracts:manage. An empty idNumber keeps the saved one. To send a photo, use multipart/form-data with this JSON in data and a JPG or PNG up to 2 MB in photo.",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
            description: "Room ID",
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: z.toJSONSchema(tenantProfileSchema, { io: "input" }),
            },
          },
        },
        responses: {
          "204": { description: "Saved" },
          "400": error(["INVALID_INPUT"], "Invalid fields"),
          "401": error(["UNAUTHENTICATED"], "No active session"),
          "403": error(["FORBIDDEN"], "Permission missing"),
          "404": error(["NOT_FOUND"], "No tenant in a permitted room"),
          "409": error(["CONFLICT"], "Changed since it was read"),
        },
      },
    },
    "/api/v1/tenants/register": {
      post: {
        tags: ["Tenants"],
        security: [{ sessionCookie: [] }],
        "x-permission": "tenants:update",
        summary: "Register a tenant, with or without a room",
        description:
          "Without a roomId only the person is saved, in propertyId, and contractId and reference are null. Pass that tenantId later to give them a room. To send a photo, use multipart/form-data with this JSON in data and a JPG or PNG up to 2 MB in photo. With a room it saves the tenant, contract, opening meter readings, monthly charges, deposit and advance payment in one transaction, or nothing. Amounts are decimal strings; optional values are empty strings. Charges, a deposit, an advance, riel or a rent other than the room price also need payments:record. Resending the same requestKey returns the first registration.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: z.toJSONSchema(tenantRegistrationSchema, { io: "input" }),
              example: {
                requestKey: "6f1c1d1e-2a3b-4c5d-8e9f-001122334455",
                name: "Sok Dara",
                phone: "012 345 678",
                email: "",
                gender: "female",
                birthDate: "1996-04-12",
                emergency: { name: "", relationship: "", phone: "" },
                tenantId: "",
                propertyId: "",
                roomId: "room-id",
                startDate: "2026-12-01",
                endDate: "",
                rent: "120",
                currency: "USD",
                electricity: { serial: "E-101", value: "1200" },
                water: { serial: "W-101", value: "100" },
                fees: [{ description: "Internet", amount: "5" }],
                deposit: "120",
                advance: "50.50",
                method: "khqr",
                reference: "",
              },
            },
          },
        },
        responses: {
          "201": {
            description:
              "Registered. receipt is null when no advance was received",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["tenantId", "contractId", "reference", "receipt"],
                  properties: {
                    tenantId: { type: "string" },
                    contractId: { type: ["string", "null"] },
                    reference: { type: ["string", "null"] },
                    receipt: { type: ["string", "null"] },
                  },
                },
              },
            },
          },
          "400": error(
            ["INVALID_INPUT"],
            "Invalid fields, a reading below or older than the last one, or a reading without a meter number",
          ),
          "401": error(["UNAUTHENTICATED"], "No active session"),
          "403": error(
            ["FORBIDDEN"],
            "No tenants:update, or money and terms without payments:record",
          ),
          "404": error(["NOT_FOUND"], "Room outside the caller's properties"),
          "409": error(
            ["CONFLICT"],
            "Room taken for these dates, or a meter number or payment reference already used",
          ),
        },
      },
    },
  };
}
