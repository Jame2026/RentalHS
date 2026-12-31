import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Principal } from "../../auth/roles";

const state = vi.hoisted(() => ({
  actor: null as Principal | null,
  queries: [] as { where: unknown }[],
  matched: 1,
}));

vi.mock("../../database/prisma", () => {
  const prisma = {
    listingInquiry: {
      findMany: async (query: { where: unknown }) => {
        state.queries.push(query);
        return [];
      },
      updateMany: async (query: { where: unknown }) => {
        state.queries.push(query);
        return { count: state.matched };
      },
    },
  };
  return { prisma, ownerPrisma: prisma };
});
vi.mock("../../guards/require-auth", async () => {
  const { AppError } = await import("../../errors/app-error");
  return {
    requireAuth: async () => {
      if (!state.actor) throw new AppError("UNAUTHENTICATED");
      return state.actor;
    },
  };
});
vi.mock("../auth/security", () => ({ throttle: vi.fn() }));
vi.mock("../../integrations/storage/private-files", () => ({
  readStoredFile: vi.fn(),
}));
vi.mock("../contracts/contract.documents", () => ({ detectType: vi.fn() }));

import {
  getListingInquiries,
  patchListingInquiry,
} from "./listing.controller";

const patch = () =>
  patchListingInquiry(
    new Request("http://localhost/api/v1/listings/inquiries/i", {
      method: "PATCH",
      body: JSON.stringify({ status: "contacted" }),
    }),
    { params: Promise.resolve({ id: "i" }) },
  );

beforeEach(() => {
  state.actor = {
    userId: "u",
    organizationId: "org",
    ownsOrganization: false,
    memberships: new Map([["property-a", "owner"]]),
  };
  state.queries = [];
  state.matched = 1;
});

describe("inquiry access", () => {
  it("needs a session", async () => {
    state.actor = null;
    expect((await getListingInquiries()).status).toBe(401);
    expect((await patch()).status).toBe(401);
    expect(state.queries).toEqual([]);
  });

  it("lists and changes only the member's properties", async () => {
    expect((await getListingInquiries()).status).toBe(200);
    expect((await patch()).status).toBe(200);
    const propertyId = { in: ["property-a"] };
    expect(state.queries[0].where).toEqual({ propertyId });
    expect(state.queries[1].where).toEqual({ id: "i", propertyId });
  });

  it("reports another property's inquiry as missing", async () => {
    state.matched = 0;
    expect((await patch()).status).toBe(404);
  });
});
