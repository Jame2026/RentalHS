import { test } from "vitest";
import assert from "node:assert/strict";
import { updateTenant } from "./tenant.service.ts";

test("assign, rename and vacate only change the matching tenant", async () => {
  for (const [previous, tenant] of [
    ["", " Dara "],
    ["Dara", "Lee"],
    ["Lee", ""],
  ]) {
    let calls = 0;
    await updateTenant(
      {
        async update(change) {
          calls++;
          assert.deepEqual(change, {
            where: { id: "unit-1", tenant: previous },
            data: { tenant: tenant.trim() },
          });
          return 1;
        },
      },
      "unit-1",
      { previous, tenant },
    );
    assert.equal(calls, 1);
  }
});
test("rejects stale or missing units", async () => {
  await assert.rejects(
    updateTenant({ update: async () => 0 }, "unit-1", {
      previous: "A",
      tenant: "B",
    }),
    { code: "CONFLICT" },
  );
});
test("invalid updates never reach the repository", async () => {
  const repository = { update: async () => assert.fail("Unexpected write") };
  for (const body of [
    null,
    { previous: "", tenant: " " },
    { previous: "", tenant: "Lee", rent: 1 },
  ]) {
    await assert.rejects(updateTenant(repository, "unit-1", body), {
      code: "INVALID_INPUT",
    });
  }
  await assert.rejects(
    updateTenant(repository, "", { previous: "A", tenant: "B" }),
    { code: "INVALID_INPUT" },
  );
});
