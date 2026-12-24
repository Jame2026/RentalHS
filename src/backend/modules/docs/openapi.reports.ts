import type { ErrorCode } from "../../errors/error-codes";
import { reports } from "@/shared/constants/reports";

type ErrorResponse = (codes: ErrorCode[], description: string) => object;

const text = { type: "string" };
const query = (name: string, schema: object = text) => ({
  name,
  in: "query",
  required: false,
  schema,
});
const filters = [
  query("propertyId"),
  query("tenantId"),
  query("status"),
  query("action"),
  query("groupBy"),
  query("overdue"),
  ...["from", "to"].map((name) =>
    query(name, { type: "string", format: "date" }),
  ),
  ...["month", "fromMonth", "toMonth"].map((name) =>
    query(name, { type: "string", example: "2026-12" }),
  ),
  query("sort"),
  query("dir", { type: "string", enum: ["asc", "desc"] }),
];

export function reportPaths(error: ErrorResponse) {
  const key = {
    name: "key",
    in: "path",
    required: true,
    schema: { type: "string", enum: reports.map((report) => report.key) },
  };
  const denied = {
    "401": error(["UNAUTHENTICATED"], "No active session"),
    "403": error(["FORBIDDEN"], "The user's role may not open this report"),
    "404": error(["NOT_FOUND"], "Unknown, or not built yet"),
  };
  const get = (summary: string, parameters: object[], type: string) => ({
    get: {
      tags: ["Reports"],
      summary,
      parameters,
      responses: {
        "200": {
          description: "OK",
          content: { [type]: { schema: { type: "object" } } },
        },
        "400": error(["INVALID_INPUT"], "A filter is not valid"),
        ...denied,
      },
    },
  });
  const json = "application/json";
  const base = "/api/v1/reports";
  return {
    [base]: get("Reports the user may open", [], json),
    [base + "/{key}"]: get(
      "One page of a report, with totals over every filtered row",
      [key, ...filters, query("page", { type: "integer", minimum: 1 })],
      json,
    ),
    [base + "/{key}/access"]: get("Whether the user may open it", [key], json),
    [base + "/{key}/csv"]: get(
      "Every filtered row as CSV",
      [key, ...filters, query("locale")],
      "text/csv",
    ),
  };
}
