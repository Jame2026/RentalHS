import { test } from "vitest";
import assert from "node:assert/strict";
import { roomSchema } from "../../../src/shared/schemas/room.schema.ts";

test("rejects empty units and negative rent", () => {
  const row = { unit: "A", tenant: "", rent: 100 };
  assert.ok(roomSchema.safeParse(row).success);
  assert.ok(!roomSchema.safeParse({ ...row, unit: " " }).success);
  assert.ok(!roomSchema.safeParse({ ...row, rent: -1 }).success);
});
