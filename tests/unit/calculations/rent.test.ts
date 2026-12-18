import { test } from "vitest";
import assert from "node:assert/strict";
import { summarize } from "../../../src/shared/schemas/room.schema.ts";

import { rentals } from "../../fixtures/rentals.ts";

test("vacancies do not contribute to monthly rent", () => {
  assert.deepEqual(summarize(rentals), { occupied: 1, vacant: 1, income: 200 });
});
