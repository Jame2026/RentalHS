import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  refused: "",
  counted: [] as string[],
  roomExists: true,
  created: 0,
}));

vi.mock("../../database/prisma", () => {
  const prisma = {
    room: {
      findFirst: async () =>
        state.roomExists ? { id: "r", floor: { propertyId: "p" } } : null,
    },
    listingInquiry: {
      create: async () => {
        state.created += 1;
        return { id: "i", status: "new", createdAt: new Date() };
      },
    },
  };
  return { prisma, ownerPrisma: prisma };
});
vi.mock("../auth/security", () => ({
  throttle: async (action: string) => {
    state.counted.push(action);
    return action !== state.refused;
  },
}));
vi.mock("../../guards/require-auth", () => ({ requireAuth: vi.fn() }));
vi.mock("../../integrations/storage/private-files", () => ({
  readStoredFile: vi.fn(),
}));
vi.mock("../contracts/contract.documents", () => ({ detectType: vi.fn() }));

import { postPublicListingInquiry } from "./listing.controller";

const send = (
  body = JSON.stringify({ name: "Sok", phone: "012 345 678" }),
) =>
  postPublicListingInquiry(
    new Request("http://localhost/api/v1/public/listings/r/inquiries", {
      method: "POST",
      body,
    }),
    { params: Promise.resolve({ roomId: "r" }) },
  );

beforeEach(() => {
  state.refused = "";
  state.counted = [];
  state.roomExists = true;
  state.created = 0;
});

describe("public inquiry limits", () => {
  it("counts the sender, then the room, then everyone", async () => {
    expect((await send()).status).toBe(201);
    expect(state.counted).toEqual(["inquiry-ip", "inquiry-room", "inquiry"]);
    expect(state.created).toBe(1);
  });

  it.each(["inquiry-ip", "inquiry-room", "inquiry"])(
    "saves nothing over the %s limit",
    async (action) => {
      state.refused = action;
      expect((await send()).status).toBe(429);
      expect(state.created).toBe(0);
    },
  );

  it("counts a missing room against the sender only", async () => {
    state.roomExists = false;
    expect((await send()).status).toBe(404);
    expect(state.counted).toEqual(["inquiry-ip"]);
  });

  it("refuses a body that is not JSON", async () => {
    for (const body of ["", "{"])
      expect((await send(body)).status).toBe(400);
    expect(state.created).toBe(0);
  });
});
