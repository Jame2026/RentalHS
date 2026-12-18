import { test } from "vitest";
import assert from "node:assert/strict";
import { tenantChange } from "../../../src/shared/schemas/tenant.schema.ts";
test("tenant changes trim names and allow explicit vacancy", () => {
  assert.equal(
    tenantChange.parse({ previous: "", tenant: " Dara " }).tenant,
    "Dara",
  );
  assert.ok(tenantChange.safeParse({ previous: "Dara", tenant: "" }).success);
});
test("rejects whitespace, missing previous names and unrelated fields", () => {
  for (const data of [
    { tenant: "Lee" },
    { previous: "", tenant: " " },
    { previous: "", tenant: "Lee", rent: 5 },
  ]) {
    assert.equal(tenantChange.safeParse(data).success, false);
  }
});
