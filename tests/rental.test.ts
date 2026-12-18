import test from "node:test";
import assert from "node:assert/strict";
import { roomSchema, summarize } from "../src/shared/schemas/room.schema.ts";

test("vacancies do not contribute to monthly rent", () => {
  assert.deepEqual(
    summarize([
      { id: "1", unit: "A", tenant: "Lee", rent: 200 },
      { id: "2", unit: "B", tenant: "", rent: 300 },
    ]),
    { occupied: 1, vacant: 1, income: 200 },
  );
});

test("rejects empty units and negative rent", () => {
  const row = { unit: "A", tenant: "", rent: 100 };
  assert.ok(roomSchema.safeParse(row).success);
  assert.ok(!roomSchema.safeParse({ ...row, unit: " " }).success);
  assert.ok(!roomSchema.safeParse({ ...row, rent: -1 }).success);
});
