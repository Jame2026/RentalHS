import { z } from "zod";
import {
  assignmentActions,
  moveInSchema,
  transferPreviewSchema,
  transferSchema,
} from "@/shared/schemas/room-assignment.schema";
import type { ErrorCode } from "../../errors/error-codes";

type ErrorResponse = (codes: ErrorCode[], description: string) => object;

export function assignmentPaths(error: ErrorResponse) {
  const common = (permission: string) => ({
    tags: ["Room assignments"],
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
  const query = (name: string, schema: object = { type: "string" }) => ({
    name,
    in: "query",
    required: false,
    schema,
  });
  const date = { type: "string", format: "date" };
  const write = (
    summary: string,
    schema: z.ZodType,
    status: "200" | "201",
    byId: boolean,
  ) => ({
    post: {
      ...common("contracts:manage"),
      summary,
      ...(byId
        ? {
            parameters: [
              {
                name: "id",
                in: "path",
                required: true,
                schema: { type: "string" },
                description: "Assignment ID",
              },
            ],
          }
        : {}),
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: z.toJSONSchema(schema, { io: "input" }),
          },
        },
      },
      responses: {
        [status]: ok("Result"),
        ...denied,
        "409": error(
          ["ROOM_OCCUPIED", "ROOM_MAINTENANCE", "ROOM_TOO_SMALL", "CONFLICT"],
          "The room cannot be given out, or the amounts changed since the preview",
        ),
      },
    },
  });
  const base = "/api/v1/room-assignments";
  return {
    [base]: {
      get: {
        ...common("rooms:read"),
        summary: "Rooms of a property by floor, with who lives in each",
        parameters: [query("propertyId")],
        responses: { "200": ok("Rooms and recent history"), ...denied },
      },
      ...write(
        "Move a tenant in: contract, assignment, readings, deposit and advance",
        moveInSchema,
        "201",
        false,
      ),
    },
    [base + "/history"]: {
      get: {
        ...common("rooms:read"),
        summary: "Move-ins, transfers and move-outs, newest first",
        parameters: [
          query("propertyId"),
          query("action", { type: "string", enum: [...assignmentActions] }),
          query("q"),
          query("from", date),
          query("to", date),
          query("page", { type: "integer", minimum: 1 }),
        ],
        responses: { "200": ok("One page of events"), ...denied },
      },
    },
    [base + "/{id}/transfer/preview"]: write(
      "Work out a transfer without saving anything",
      transferPreviewSchema,
      "200",
      true,
    ),
    [base + "/{id}/transfer"]: write(
      "Bill the old room, close it and open a linked contract for the new one",
      transferSchema,
      "201",
      true,
    ),
  };
}
