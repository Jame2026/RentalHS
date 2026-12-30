import { Prisma } from "@prisma/client";
import { expect, it, vi } from "vitest";
import { logActivity } from "../audit-logs/activity.service";
import { settleDepositIn } from "./deposit.repository";

vi.mock("../audit-logs/activity.service", () => ({ logActivity: vi.fn() }));
vi.mock("../tenant-ledger/tenant-ledger.posting", () => ({
  postDeposit: vi.fn(),
}));

const date = "2026-12-10";
const actor = { userId: "owner", propertyIds: ["other", "property"] };
const input = {
  type: "forfeited" as const,
  amount: "3",
  date,
  reason: "correction",
  requestKey: "private-key",
};

function transaction() {
  return {
    $queryRaw: async () => [{ id: "deposit", propertyId: "property" }],
    deposit: {
      findUniqueOrThrow: async () => ({
        amount: new Prisma.Decimal(10),
        currency: "USD",
        receivedAt: new Date(date),
        transactions: [],
      }),
    },
    depositTransaction: {
      findUnique: vi.fn(),
      create: vi.fn().mockResolvedValue({ id: "movement" }),
    },
    auditLog: { create: vi.fn() },
  };
}

it("logs the held balance in the settlement transaction only once", async () => {
  const tx = transaction();
  const settle = () =>
    settleDepositIn(
      tx as unknown as Prisma.TransactionClient,
      actor,
      "deposit",
      input,
      date,
    );
  await settle();
  tx.depositTransaction.findUnique.mockResolvedValue({
    id: "movement",
    depositId: "deposit",
    type: input.type,
    amountMinor: 300n,
    invoiceId: null,
  });
  await settle();
  expect(logActivity).toHaveBeenCalledTimes(1);
  expect(logActivity).toHaveBeenCalledWith(tx, {
    actorId: "owner",
    propertyId: "property",
    action: "deposit.forfeited",
    recordId: "deposit",
    before: { amountMinor: 1000n },
    after: { amountMinor: 700n },
    reason: "correction",
    messageValues: { amountMinor: 300n, currency: "USD" },
  });
});

it.each(["voided", "forfeited"] as const)(
  "rejects blank reasons for %s before posting",
  async (type) => {
    const tx = transaction();
    await expect(
      settleDepositIn(
        tx as unknown as Prisma.TransactionClient,
        actor,
        "deposit",
        { ...input, type, reason: " " },
        date,
      ),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect(tx.depositTransaction.create).not.toHaveBeenCalled();
  },
);
