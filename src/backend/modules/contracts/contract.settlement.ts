import type { PrismaClient } from "@prisma/client";
import type {
  SettleContractDepositInput,
  SettlementInput,
} from "../../../shared/schemas/contract.schema.ts";
import type { ContractActionResult } from "../../../shared/types/contract.types.ts";
import type { Currency } from "../../../shared/types/currency.types.ts";
import { localDate } from "../../../shared/utils/date.ts";
import {
  payOldest,
  splitDeposit,
  splitFits,
  type DepositSplit,
} from "../../../shared/utils/deposit-split.ts";
import { AppError } from "../../errors/app-error.ts";
import { depositTotals } from "../deposits/deposit.calculator.ts";
import {
  contractChain,
  settleDepositIn,
  unpaidInvoices,
  type DepositActor,
} from "../deposits/deposit.repository.ts";
import { decimalString } from "../tenant-ledger/tenant-ledger.calculator.ts";
import { minorOf } from "../tenant-ledger/tenant-ledger.repository.ts";
import {
  isUniqueViolation,
  lockContract,
  minorAmount,
  type Tx,
} from "./contract.common.ts";

// Locks the contract's deposits and returns those that still hold money.
export async function heldDeposits(tx: Tx, contractId: string) {
  await tx.$queryRaw`
 SELECT id FROM deposits WHERE contract_id = ${contractId} ORDER BY received_at, id FOR UPDATE`;
  const rows = await tx.deposit.findMany({
    where: { contractId },
    orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
    include: { transactions: true },
  });
  return rows
    .map((row) => ({
      id: row.id,
      held: depositTotals(minorOf(row.amount, row.currency), row.transactions)
        .remaining,
    }))
    .filter((row) => row.held > 0n);
}

const sum = (values: bigint[]) => values.reduce((a, b) => a + b, 0n);

// Splits everything the contract holds between its unpaid invoices (oldest
// first), the tenant and the landlord. Each part goes through the security
// deposit module, which writes the payment, ledger and history.
export async function settleHeld(
  tx: Tx,
  actor: DepositActor,
  contractId: string,
  currency: Currency,
  input: SettlementInput,
  requestKey: string,
  today: string,
): Promise<DepositSplit> {
  const deposits = await heldDeposits(tx, contractId);
  // Lock every invoice before the first payment takes a number: recording a
  // payment locks them in that order too, so neither waits on the other.
  await tx.$queryRaw`
 SELECT id FROM invoices WHERE contract_id = ANY(${await contractChain(tx, contractId)}::text[])
  AND status = 'issued' ORDER BY due_date, id FOR UPDATE`;
  const held = sum(deposits.map((row) => row.held));
  const invoices = await unpaidInvoices(tx, contractId, currency);
  const owed = sum(invoices.map((row) => BigInt(row.dueMinor)));
  const split = splitDeposit(input.mode, held, owed, {
    applied: minorAmount(input.applied, currency),
    refunded: minorAmount(input.refunded, currency),
    forfeited: minorAmount(input.forfeited, currency),
  });
  if (!splitFits(split, held, owed)) throw new AppError("INVALID_INPUT");
  if (split.forfeited > 0n && !input.reason)
    throw new AppError("INVALID_INPUT");

  type Part = {
    type: "applied" | "refunded" | "forfeited";
    amount: bigint;
    invoiceId: string;
  };
  const parts: Part[] = payOldest(split.applied, invoices).map(
    ({ invoice, amount }) => ({
      type: "applied",
      amount,
      invoiceId: invoice.id,
    }),
  );
  for (const type of ["refunded", "forfeited"] as const)
    if (split[type] > 0n)
      parts.push({ type, amount: split[type], invoiceId: "" });

  let step = 0;
  for (const deposit of deposits) {
    let left = deposit.held;
    while (left > 0n && parts.length) {
      const [part] = parts;
      const amount = part.amount < left ? part.amount : left;
      const base = {
        amount: decimalString(amount, currency),
        date: input.date,
        requestKey: `${requestKey}:${step++}`,
      };
      await settleDepositIn(
        tx,
        actor,
        deposit.id,
        part.type === "applied"
          ? { type: "applied", ...base, invoiceId: part.invoiceId }
          : part.type === "refunded"
            ? {
                type: "refunded",
                ...base,
                method: input.method,
                reference: input.reference,
              }
            : { type: "forfeited", ...base, reason: input.reason },
        today,
      );
      left -= amount;
      part.amount -= amount;
      if (part.amount === 0n) parts.shift();
    }
  }
  return split;
}

// Settles the deposit from the contract page. The confirmed amounts must
// still be right, and a repeated request returns the first result.
export async function settleContractDeposit(
  db: PrismaClient,
  actor: DepositActor,
  contractId: string,
  input: SettleContractDepositInput,
  today = localDate(),
): Promise<ContractActionResult> {
  try {
    return await db.$transaction(
      async (tx) => {
        const { currency } = await lockContract(tx, actor, contractId);
        const first = await tx.depositTransaction.findUnique({
          where: { requestKey: input.requestKey + ":0" },
          select: { deposit: { select: { contractId: true } } },
        });
        if (first) {
          if (first.deposit.contractId !== contractId)
            throw new AppError("CONFLICT");
          return { id: contractId, duplicate: true, sample: false };
        }
        if (!(await heldDeposits(tx, contractId)).length)
          throw new AppError("CONFLICT");
        const split = await settleHeld(
          tx,
          actor,
          contractId,
          currency,
          input,
          input.requestKey,
          today,
        );
        for (const key of ["applied", "refunded", "forfeited"] as const)
          if (split[key] !== BigInt(input.expected[key]))
            throw new AppError("CONFLICT");
        return { id: contractId, duplicate: false, sample: false };
      },
      { timeout: 15000 },
    );
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError("CONFLICT");
    throw error;
  }
}
