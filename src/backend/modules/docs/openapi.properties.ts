import { z } from "zod";
import {
  propertyFileKinds,
  propertySchema,
  propertyUpdateSchema,
} from "@/shared/schemas/property.schema";
import {
  roomMaintenanceSchema,
  roomSchema,
  roomUpdateSchema,
} from "@/shared/schemas/room.schema";
import { roomStatuses } from "@/shared/constants/statuses";
import type { ErrorCode } from "../../errors/error-codes";

type ErrorResponse = (codes: ErrorCode[], description: string) => object;

const id = (description: string) => ({
  name: "id",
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

export function propertyPaths(error: ErrorResponse) {
  const common = (tag: string, permission: string) => ({
    tags: [tag],
    security: [{ sessionCookie: [] }],
    "x-permission": permission,
  });
  const ok = (description: string) => ({
    description,
    content: { "application/json": { schema: { type: "object" } } },
  });
  const denied = {
    "400": error(["INVALID_INPUT"], "Invalid fields"),
    "401": error(["UNAUTHENTICATED"], "No active session"),
    "403": error(["FORBIDDEN"], "The caller lacks the permission"),
    "404": error(["NOT_FOUND"], "Record outside the caller's properties"),
  };
  const body = (schema: z.ZodType) => ({
    required: true,
    content: {
      "application/json": { schema: z.toJSONSchema(schema, { io: "input" }) },
    },
  });
  const property = [id("Property ID")];
  const room = [id("Room ID")];
  return {
    "/api/v1/properties": {
      get: {
        ...common("Properties", "properties:read"),
        summary: "Properties the caller may see, with room counts",
        parameters: [
          query(
            "archived",
            { type: "string", enum: ["1"] },
            "1 lists archived properties instead",
          ),
        ],
        responses: { "200": ok("Properties"), ...denied },
      },
      post: {
        ...common("Properties", "properties:manage"),
        summary: "Create a property",
        description:
          "Creates its floors and makes the caller its owner. An empty code takes the next free one. billing is required here.",
        requestBody: body(propertySchema),
        responses: {
          "201": ok("Created"),
          ...denied,
          "409": error(["CONFLICT"], "The code is in use"),
        },
      },
    },
    "/api/v1/properties/{id}": {
      get: {
        ...common("Properties", "properties:read"),
        summary: "A property with its room totals and one page of rooms",
        description:
          "Totals cover every room that is not archived, whatever the filters. rentRoll has one total for each currency in minor units, and is null without contracts:read.",
        parameters: [
          ...property,
          query("q", { type: "string", maxLength: 80 }, "Room or tenant"),
          query(
            "status",
            { type: "string", enum: roomStatuses },
            "Room status today",
          ),
          query("page", { type: "integer", minimum: 1, default: 1 }, "Page"),
        ],
        responses: { "200": ok("Property"), ...denied },
      },
      patch: {
        ...common("Properties", "properties:update"),
        summary: "Edit a property",
        description:
          "version is the updatedAt the edit started from. Only empty top floors can be removed. billing null keeps the rates, fees and payment details; sending it needs billing:configure. A changed rate starts today and never alters an existing invoice.",
        parameters: property,
        requestBody: body(propertyUpdateSchema),
        responses: {
          "200": ok("Saved"),
          ...denied,
          "409": error(
            ["CONFLICT"],
            "Code in use, a removed floor has rooms, archived, or changed by someone else",
          ),
        },
      },
    },
    "/api/v1/properties/{id}/files": {
      post: {
        ...common("Properties", "properties:update"),
        summary: "Upload a photo or document",
        description:
          "Up to 10 MB. Photos and the QR code are JPG or PNG; floor plans and legal documents may be PDF. A new cover or payment_qr replaces the old one. payment_qr also needs billing:configure.",
        parameters: property,
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                required: ["file", "kind", "title", "expiresOn"],
                properties: {
                  file: { type: "string", format: "binary" },
                  kind: { type: "string", enum: propertyFileKinds },
                  title: { type: "string", maxLength: 120 },
                  expiresOn: {
                    type: "string",
                    description: "YYYY-MM-DD, or empty",
                  },
                },
              },
            },
          },
        },
        responses: {
          "200": ok("Saved"),
          ...denied,
          "409": error(["CONFLICT"], "Archived, or already has 40 files"),
        },
      },
    },
    "/api/v1/properties/{id}/files/{fileId}": {
      get: {
        ...common("Properties", "properties:read"),
        summary: "Open a photo or document",
        description:
          "Legal documents need properties:update. Without it they are reported as not found.",
        parameters: [...property, { ...id("File ID"), name: "fileId" }],
        responses: { "200": { description: "The file" }, ...denied },
      },
      delete: {
        ...common("Properties", "properties:update"),
        summary: "Delete a photo or document",
        parameters: [...property, { ...id("File ID"), name: "fileId" }],
        responses: {
          "200": ok("Deleted"),
          ...denied,
          "409": error(["CONFLICT"], "Property archived"),
        },
      },
    },
    "/api/v1/properties/{id}/archive": {
      post: {
        ...common("Properties", "properties:manage"),
        summary: "Archive a property",
        description:
          "Hides it from lists and room selection. Nothing is deleted. Repeating it changes nothing.",
        parameters: property,
        responses: {
          "200": ok("Archived"),
          ...denied,
          "409": error(
            ["CONFLICT"],
            "A room has an active or upcoming contract",
          ),
        },
      },
    },
    "/api/v1/properties/{id}/restore": {
      post: {
        ...common("Properties", "properties:manage"),
        summary: "Restore an archived property",
        parameters: property,
        responses: { "200": ok("Restored"), ...denied },
      },
    },
    "/api/v1/rooms": {
      get: {
        ...common("Rooms", "rooms:read"),
        summary: "Rooms with their status and current tenant",
        responses: { "200": ok("Rooms"), ...denied },
      },
      post: {
        ...common("Rooms", "rooms:create"),
        summary: "Add a room",
        description:
          "The floor must exist in the property. A tenant name starts a contract today at the listed rate. To send photos, use multipart/form-data with this JSON in data, one JPG or PNG in cover and others in gallery, each up to 2 MB and 9 MB together.",
        requestBody: body(roomSchema),
        responses: {
          "201": ok("Created"),
          ...denied,
          "409": error(
            ["CONFLICT"],
            "Room number used in this property, meter number in use, or property archived",
          ),
        },
      },
    },
    "/api/v1/rooms/{id}": {
      get: {
        ...common("Rooms", "rooms:read"),
        summary: "Room details",
        parameters: room,
        responses: { "200": ok("Room"), ...denied },
      },
      patch: {
        ...common("Rooms", "rooms:create"),
        summary: "Edit a room",
        description:
          "Optional fields left out keep their value. A saved meter number can be corrected but not cleared. To send photos, use multipart/form-data with this JSON in data, one JPG or PNG in cover and others in gallery, each up to 2 MB and 9 MB together.",
        parameters: room,
        requestBody: body(roomUpdateSchema),
        responses: {
          "200": ok("Saved"),
          ...denied,
          "409": error(
            ["CONFLICT"],
            "Stale version, number in use, property archived, or a currency or maintenance change during a contract",
          ),
        },
      },
      delete: {
        ...common("Rooms", "rooms:create"),
        summary: "Delete a room",
        description:
          "A room with past contracts or other records is hidden and its records stay. An unused one is removed.",
        parameters: room,
        responses: {
          "200": ok("Deleted"),
          ...denied,
          "409": error(
            ["CONFLICT"],
            "Active or upcoming contract, equipment in the room, or property archived",
          ),
        },
      },
    },
    "/api/v1/rooms/{id}/photos/{name}": {
      get: {
        ...common("Rooms", "rooms:read"),
        summary: "An uploaded room photo",
        parameters: [...room, { ...id("Photo name"), name: "name" }],
        responses: {
          "200": {
            description: "JPG or PNG",
            content: { "image/*": { schema: { type: "string" } } },
          },
          ...denied,
        },
      },
    },
    "/api/v1/rooms/{id}/maintenance": {
      patch: {
        ...common("Rooms", "rooms:create"),
        summary: "Start or end maintenance",
        parameters: room,
        requestBody: body(roomMaintenanceSchema),
        responses: {
          "200": ok("Saved"),
          ...denied,
          "409": error(
            ["CONFLICT"],
            "Active or upcoming contract, or property archived",
          ),
        },
      },
    },
  };
}
