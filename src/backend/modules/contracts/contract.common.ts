import { Prisma, type PrismaClient } from "@prisma/client";
import type { Currency } from "../../../shared/types/currency.types.ts";
import { AppError } from "../../errors/app-error.ts";
import { logActivity, type ActivityEvent } from "../audit-logs/activity.service.ts";
import { feeNames } from "../billing/billing.fees.ts";
import { asDate } from "../billing/billing.repository.ts";
import {
  decimalString,
  parseAmount,
} from "../tenant-ledger/tenant-ledger.calculator.ts";

export type Tx = Prisma.TransactionClient;
export type Db = Tx | PrismaClient;
export type ContractActor = {
  userId: string | null;
  propertyIds: readonly string[];
};

export const inScope = (propertyIds: readonly string[]) => ({
  room: { floor: { propertyId: { in: [...propertyIds] } } },
});

export const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === "P2002";

// A typed amount in minor units; zero is allowed. Riel with decimals is a bad
// request.
export function minorAmount(value: string, currency: Currency) {
  if (!/[1-9]/.test(value)) return 0n;
  try {
    return parseAmount(value, currency);
  } catch {
    throw new AppError("INVALID_INPUT");
  }
}

export const decimal = (value: string, currency: Currency) =>
  decimalString(minorAmount(value, currency), currency);

export const activityRoom = { floor: { select: { propertyId: true } } } as const;

export function contractActivity(
  tx: Tx,
  actorId: string | null,
  contract: { id: string; number: string; room: { floor: { propertyId: string } } },
  action: string,
  details: Pick<ActivityEvent, "before" | "after" | "reason" | "messageValues" | "recordId"> = {},
) {
  return logActivity(tx, {
    actorId,
    action,
    propertyId: contract.room.floor.propertyId,
    recordId: contract.id,
    ...details,
    messageValues: { contractNumber: contract.number, ...details.messageValues },
  });
}

// Locks the room, then the contract, and returns the contract. Everything that
// changes a contract takes the locks in this order: room, contract, deposit,
// invoice. NO KEY UPDATE lets other rows keep referring to them.
export async function lockContract(tx: Tx, actor: ContractActor, id: string) {
  const [found] = await tx.$queryRaw<{ roomId: string }[]>`
 SELECT c.room_id AS "roomId" FROM contracts c JOIN rooms r ON r.id = c.room_id
 JOIN floors f ON f.id = r.floor_id
 WHERE c.id = ${id} AND f.property_id = ANY(${[...actor.propertyIds]}::text[])`;
  if (!found) throw new AppError("NOT_FOUND");
  await tx.$queryRaw`SELECT id FROM rooms WHERE id = ${found.roomId} FOR NO KEY UPDATE`;
  await tx.$queryRaw`SELECT id FROM contracts WHERE id = ${id} FOR NO KEY UPDATE`;
  return tx.contract.findUniqueOrThrow({
    where: { id },
    include: {
      room: { select: { capacity: true, unit: true, ...activityRoom } },
      renewedBy: {
        select: { id: true, number: true, status: true, startDate: true },
      },
      tenants: true,
      fees: true,
    },
  });
}

// Whether another contract holds the room on any of these days. Someone may
// move in on the day a finished contract ended.
export async function roomTaken(
  tx: Tx,
  roomId: string,
  startDate: string,
  endDate: string | null,
  exceptIds: string[],
) {
  const start = asDate(startDate);
  const count = await tx.contract.count({
    where: {
      roomId,
      id: { notIn: exceptIds },
      ...(endDate ? { startDate: { lte: asDate(endDate) } } : {}),
      OR: [
        {
          status: { in: ["active", "scheduled"] },
          OR: [{ endDate: null }, { endDate: { gte: start } }],
        },
        {
          status: { in: ["expired", "terminated", "transferred"] },
          endDate: { gt: start },
        },
      ],
    },
  });
  return count > 0;
}

export const audit = (
  tx: Db,
  userId: string | null,
  action: string,
  contractId: string,
  metadata: Prisma.InputJsonObject,
) =>
  tx.auditLog.create({
    data: {
      userId,
      action,
      entity: "contract",
      entityId: contractId,
      metadata,
    },
  });

// Fixed monthly fees and the name each carries on invoices.
// Water has no property default to cancel, so its 0 is not stored.
export const keepsFee = (kind: string, value: string) =>
  kind === "water" ? /[1-9]/.test(value) : value !== "";

export const fixedFees = [
  { kind: "water", field: "waterFee", description: feeNames.water },
  { kind: "trash", field: "trashFee", description: feeNames.trash },
  { kind: "internet", field: "internetFee", description: feeNames.internet },
  {
    kind: "maintenance",
    field: "maintenanceFee",
    description: feeNames.maintenance,
  },
] as const;
