import { z } from "zod";
import {
  transferSchema,
  adjustmentSchema,
  inventoryItemSchema,
  inventoryItemUpdateSchema,
  purchaseSchema,
  reversalSchema,
  usageSchema,
} from "@/shared/schemas/inventory.schema";
import type { ErrorCode } from "../../errors/error-codes";

type ErrorResponse = (codes: ErrorCode[], description: string) => object;
const param = (name: string, place: "path" | "query", description: string) => ({
  name,
  in: place,
  required: place === "path",
  schema: { type: "string" },
  description,
});

export function inventoryPaths(error: ErrorResponse) {
  const responses = (conflict?: string) => ({
    "200": { description: "OK, or already saved" },
    "201": { description: "Saved" },
    "400": error(["INVALID_INPUT"], "Invalid fields"),
    "401": error(["UNAUTHENTICATED"], "No active session"),
    "403": error(["FORBIDDEN"], "The caller lacks the permission"),
    "404": error(["NOT_FOUND"], "Record outside the caller's properties"),
    ...(conflict ? { "409": error(["CONFLICT"], conflict) } : {}),
  });
  const operation = (permission: string, summary: string) => ({
    tags: [permission === "expenses:read" ? "Expenses" : "Inventory"],
    security: [{ sessionCookie: [] }],
    "x-permission": permission,
    summary,
  });
  const body = (schema: z.ZodType) => ({
    required: true,
    content: {
      "application/json": { schema: z.toJSONSchema(schema, { io: "input" }) },
    },
  });
  const parameters = [param("id", "path", "Item ID")];
  const post = (
    permission: string,
    summary: string,
    conflict: string,
    schema?: z.ZodType,
  ) => ({
    post: {
      ...operation(permission, summary),
      parameters,
      ...(schema ? { requestBody: body(schema) } : {}),
      responses: responses(conflict),
    },
  });
  const base = "/api/v1/inventory";
  return {
    [base]: {
      get: {
        ...operation("inventory:read", "Items with stock, and totals"),
        description:
          "The summary covers every active item, whatever the filters. Costs are null without inventory:manage.",
        parameters: [
          param("q", "query", "Item name"),
          param("category", "query", "Category ID"),
          param("property", "query", "Property ID"),
          param("low", "query", "1 for low stock only"),
          param("archived", "query", "1 for archived items instead"),
          param("page", "query", "Page of 25"),
        ],
        responses: responses(),
      },
      post: {
        ...operation(
          "inventory:manage",
          "Add an item with optional opening stock and no expense",
        ),
        requestBody: body(inventoryItemSchema),
        responses: responses("Name in use in this category"),
      },
    },
    [base + "/{id}"]: {
      get: {
        ...operation("inventory:read", "One item and its movements"),
        parameters: [
          ...parameters,
          param("page", "query", "Page of 25, newest first"),
          param("movement", "query", "Opens the page with this movement"),
        ],
        responses: responses(),
      },
      patch: {
        ...operation("inventory:manage", "Edit an item"),
        parameters,
        requestBody: body(inventoryItemUpdateSchema),
        responses: responses(
          "Name in use, changed by someone else, archived, or a new currency after the first movement",
        ),
      },
    },
    [base + "/{id}/rooms"]: {
      get: {
        ...operation("inventory:use", "Rooms the item can be used in"),
        parameters,
        responses: responses(),
      },
    },
    [base + "/{id}/purchases"]: post(
      "inventory:manage",
      "Buy stock with one linked expense. Send multipart with data (this JSON) and receipt to attach a file",
      "Item or property archived, or the request key was used for something else",
      purchaseSchema,
    ),
    [base + "/{id}/usage"]: post(
      "inventory:use",
      "Use stock in a room at the average cost",
      "More than is on hand",
      usageSchema,
    ),
    [base + "/{id}/transfers"]: post(
      "inventory:manage",
      "Move all stock to another storage location",
      "Location changed",
      transferSchema,
    ),
    [base + "/{id}/movements/{movementId}/return"]: {
      post: {
        ...operation("inventory:adjust", "Return an entire room usage"),
        parameters: [...parameters, param("movementId", "path", "Usage ID")],
        requestBody: body(reversalSchema),
        responses: responses("Already returned or reversed"),
      },
    },
    [base + "/{id}/adjustments"]: post(
      "inventory:adjust",
      "Set the stock to a counted quantity",
      "The stock changed since it was counted",
      adjustmentSchema,
    ),
    [base + "/{id}/movements/{movementId}/reverse"]: {
      post: {
        ...operation("inventory:adjust", "Reverse a movement"),
        description: "Reversing a purchase also voids its expense.",
        parameters: [...parameters, param("movementId", "path", "Movement ID")],
        requestBody: body(reversalSchema),
        responses: responses(
          "Already reversed, or later movements used this stock",
        ),
      },
    },
    [base + "/{id}/archive"]: post(
      "inventory:manage",
      "Archive an item without stock",
      "Stock on hand",
    ),
    [base + "/{id}/restore"]: post(
      "inventory:manage",
      "Restore an archived item",
      "An active item has the same name",
    ),
    "/api/v1/expenses": {
      get: {
        ...operation("expenses:read", "Recorded expenses, newest first"),
        parameters: [param("page", "query", "Page of 25")],
        responses: responses(),
      },
    },
    "/api/v1/expenses/{id}/receipt": {
      get: {
        ...operation("expenses:read", "Open the receipt of an expense"),
        parameters: [param("id", "path", "Expense ID")],
        responses: responses(),
      },
    },
  };
}
