import { expect, test } from "vitest";
import { loadOrganizationId } from "@/backend/modules/organizations/organization.repository";

type Row = { organizationId: string; role: "owner" | "admin" | "member" };
const db = (rows: Row[]) =>
  ({
    organizationMember: { findMany: async () => rows },
  }) as unknown as Parameters<typeof loadOrganizationId>[0];

test("a user works in the organization they own, else the first they joined", async () => {
  expect(
    await loadOrganizationId(
      db([
        { organizationId: "joined", role: "member" },
        { organizationId: "owned", role: "owner" },
      ]),
      "user",
    ),
  ).toBe("owned");
  expect(
    await loadOrganizationId(
      db([
        { organizationId: "first", role: "member" },
        { organizationId: "second", role: "admin" },
      ]),
      "user",
    ),
  ).toBe("first");
  expect(await loadOrganizationId(db([]), "user")).toBeNull();
});
