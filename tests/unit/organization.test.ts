import { expect, test } from "vitest";
import { loadOrganization } from "@/backend/modules/organizations/organization.repository";

type Row = { organizationId: string; role: "owner" | "admin" | "member" };
const db = (rows: Row[]) =>
  ({
    organizationMember: { findMany: async () => rows },
  }) as unknown as Parameters<typeof loadOrganization>[0];

test("a user works in the organization they own, else the first they joined", async () => {
  expect(
    await loadOrganization(
      db([
        { organizationId: "joined", role: "member" },
        { organizationId: "owned", role: "owner" },
      ]),
      "user",
    ),
  ).toEqual({ id: "owned", role: "owner" });
  expect(
    await loadOrganization(
      db([
        { organizationId: "first", role: "member" },
        { organizationId: "second", role: "admin" },
      ]),
      "user",
    ),
  ).toEqual({ id: "first", role: "member" });
  expect(await loadOrganization(db([]), "user")).toBeNull();
});
