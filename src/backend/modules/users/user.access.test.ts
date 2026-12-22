import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Principal } from "../../auth/roles";
import type { AdminActor } from "./user.policy";

// Every users route refuses anyone who is not a Super Admin or owner.
const state = vi.hoisted(() => ({
  principal: null as Principal | null,
  role: null as AdminActor["role"],
  calls: [] as string[],
}));

vi.mock("../../config/application", () => ({ application: { demo: false } }));
vi.mock("../../database/prisma", () => ({ prisma: {} }));
vi.mock("../../guards/require-auth", async () => {
  const { AppError } = await import("../../errors/app-error");
  return {
    requireAuth: async () => {
      if (!state.principal) throw new AppError("UNAUTHENTICATED");
      return state.principal;
    },
  };
});
vi.mock("./user.repository", () => ({
  loadAdminActor: async (_db: unknown, principal: Principal) => ({
    userId: principal.userId,
    organizationId: principal.organizationId,
    role: state.role,
  }),
  listUsers: async () => {
    state.calls.push("list");
    return { rows: [] };
  },
  userDetail: async () => {
    state.calls.push("detail");
    return {};
  },
}));
vi.mock("./user.actions", () => {
  const record = (name: string) => async () => {
    state.calls.push(name);
    return { id: "u", delivery: null };
  };
  return {
    createUser: record("create"),
    updateUser: record("update"),
    setUserActive: record("status"),
    resendInvitation: record("invite"),
    sendPasswordReset: record("reset"),
    userPhoto: record("photo"),
  };
});

import * as routes from "./user.controller";

const context = { params: Promise.resolve({ id: "u" }) };
const json = (method: string, body: unknown = {}) =>
  new Request("http://localhost/api/v1/users", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const input = { name: "Test User", email: "user@example.test", role: "staff" };
const calls: [string, () => Promise<Response>][] = [
  ["list", () => routes.getUsers(new Request("http://localhost/api/v1/users"))],
  ["create", () => routes.postUser(json("POST", input))],
  ["detail", () => routes.getUser(new Request("http://localhost"), context)],
  ["update", () => routes.patchUser(json("PATCH", input), context)],
  ["activate", () => routes.activateUser(json("POST"), context)],
  ["deactivate", () => routes.deactivateUser(json("POST"), context)],
  ["invite", () => routes.postInvitation(json("POST"), context)],
  ["reset", () => routes.postPasswordReset(json("POST"), context)],
  [
    "photo",
    () => routes.getUserPhoto(new Request("http://localhost"), context),
  ],
];

describe("users routes", () => {
  beforeEach(() => {
    state.calls = [];
    state.principal = {
      userId: "me",
      organizationId: "org",
      ownsOrganization: false,
      memberships: new Map(),
    };
  });

  it("returns 401 to anyone signed out", async () => {
    state.principal = null;
    for (const [, call] of calls) expect((await call()).status).toBe(401);
    expect(state.calls).toEqual([]);
  });

  it.each(["manager", "staff", null] as const)(
    "returns 403 to a %s and changes nothing",
    async (role) => {
      state.role = role;
      for (const [, call] of calls) expect((await call()).status).toBe(403);
      expect(state.calls).toEqual([]);
    },
  );

  it.each(["owner", "super_admin"] as const)("serves a %s", async (role) => {
    state.role = role;
    for (const [, call] of calls)
      expect((await call()).status).toBeLessThan(300);
    expect(state.calls).toHaveLength(calls.length);
  });

  it("refuses an invalid user before any change", async () => {
    state.role = "owner";
    const response = await routes.postUser(
      json("POST", { ...input, email: "not-an-email", password: "x" }),
    );
    expect(response.status).toBe(400);
    expect(state.calls).toEqual([]);
  });
});
