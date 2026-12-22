import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Principal } from "../../auth/roles";

const state = vi.hoisted(() => ({
  actor: null as Principal | null,
  calls: [] as { name: string; args: unknown[] }[],
}));

vi.mock("../../config/application", () => ({ application: { demo: false } }));
vi.mock("../../database/prisma", () => ({ prisma: {} }));
vi.mock("../../guards/require-auth", async () => {
  const { AppError } = await import("../../errors/app-error");
  return {
    requireAuth: async () => {
      if (!state.actor) throw new AppError("UNAUTHENTICATED");
      return state.actor;
    },
  };
});
vi.mock("./deposit.repository", () => {
  const answer =
    (name: string, value: unknown) =>
    async (...args: unknown[]) => {
      state.calls.push({ name, args });
      return value;
    };
  const saved = { depositId: "d", transactionId: "t", duplicate: false };
  return {
    listDeposits: answer("list", { rows: [], total: 0 }),
    depositSummary: answer("summary", {}),
    depositDetail: answer("detail", null),
    activeContracts: answer("contracts", []),
    recordDeposit: answer("record", saved),
    settleDeposit: answer("settle", saved),
    reverseSettlement: answer("reverse", saved),
  };
});

import * as routes from "./deposit.controller";

const requestKey = "6f1c1d1e-2a3b-4c5d-8e9f-001122334455";
const date = "2026-12-10";
const post = (body: unknown) =>
  new Request("http://localhost/api/v1/deposits", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const params = { params: Promise.resolve({ id: "d", transactionId: "t" }) };
const writes: [string, () => Promise<Response>][] = [
  [
    "record",
    () =>
      routes.postDepositRecord(
        post({
          contractId: "c",
          amount: "100",
          date,
          method: "cash",
          requestKey,
        }),
      ),
  ],
  [
    "apply",
    () =>
      routes.applyDeposit(
        post({ invoiceId: "i", amount: "1", date, requestKey }),
        params,
      ),
  ],
  [
    "refund",
    () =>
      routes.refundDeposit(
        post({ amount: "1", date, method: "cash", requestKey }),
        params,
      ),
  ],
  [
    "forfeit",
    () =>
      routes.forfeitDeposit(
        post({ amount: "1", date, reason: "Damage", requestKey }),
        params,
      ),
  ],
  [
    "void",
    () => routes.voidDeposit(post({ reason: "Mistake", requestKey }), params),
  ],
  [
    "reverse",
    () =>
      routes.reverseDepositTransaction(
        post({ reason: "Mistake", requestKey }),
        params,
      ),
  ],
];
const signIn = (role: "owner" | "manager" | "staff") => {
  state.actor = {
    userId: "u",
    organizationId: "org",
    ownsOrganization: false,
    memberships: new Map([["property-a", role]]),
  };
};

beforeEach(() => {
  state.actor = null;
  state.calls = [];
});

describe("deposit access", () => {
  it.each(writes)("%s needs a session and payments:record", async (_, run) => {
    expect((await run()).status).toBe(401);
    signIn("staff");
    expect((await run()).status).toBe(403);
    expect(state.calls).toEqual([]);
    for (const role of ["owner", "manager"] as const) {
      signIn(role);
      expect((await run()).status).toBe(201);
    }
    // The caller's properties come from the membership, not the request.
    expect(state.calls[0].args[1]).toEqual({
      userId: "u",
      propertyIds: ["property-a"],
    });
  });

  it("hides the list and details from staff", async () => {
    const list = () =>
      routes.listDepositsRoute(new Request("http://localhost/api/v1/deposits"));
    expect((await list()).status).toBe(401);
    signIn("staff");
    expect((await list()).status).toBe(403);
    expect(
      (await routes.readDeposit(new Request("http://localhost"), params))
        .status,
    ).toBe(403);
    expect(state.calls).toEqual([]);
    signIn("manager");
    expect((await list()).status).toBe(200);
  });

  it("refuses bad input before touching data", async () => {
    signIn("owner");
    const bad = [
      routes.refundDeposit(
        post({ amount: "0", date, method: "cash", requestKey }),
        params,
      ),
      routes.refundDeposit(
        post({ amount: "-1", date, method: "cash", requestKey }),
        params,
      ),
      // A deposit cannot be refunded out of a deposit.
      routes.refundDeposit(
        post({ amount: "1", date, method: "security_deposit", requestKey }),
        params,
      ),
      routes.forfeitDeposit(
        post({ amount: "1", date, reason: "  ", requestKey }),
        params,
      ),
      routes.applyDeposit(post({ amount: "1", date, requestKey }), params),
      routes.reverseDepositTransaction(post({ requestKey }), params),
    ];
    for (const response of await Promise.all(bad))
      expect(response.status).toBe(400);
    expect(state.calls).toEqual([]);
  });
});
