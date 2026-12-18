import { test } from "vitest";
import assert from "node:assert/strict";
import { updateTenant } from "../../../src/backend/modules/tenants/tenant.service.ts";
import { rentals } from "../../fixtures/rentals.ts";
import { mockTenantRepository } from "../../mocks/tenant-repository.ts";

test("stale tenant changes preserve the latest assignment and rent", async () => {
  const { rows, repository } = mockTenantRepository(rentals);
  await updateTenant(repository, "2", { previous: "", tenant: " Dara " });
  await assert.rejects(
    updateTenant(repository, "2", { previous: "", tenant: "B" }),
    { code: "CONFLICT" },
  );
  assert.deepEqual(rows, [rentals[0], { ...rentals[1], tenant: "Dara" }]);
  await updateTenant(repository, "2", { previous: "Dara", tenant: "" });
  assert.deepEqual(rows, rentals);
});
