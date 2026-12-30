import {
  Prisma,
  type Contract,
  type ContractFee,
  type ContractOccupant,
  type PrismaClient,
} from "@prisma/client";
import type {
  ContractTermsInput,
  OccupantInput,
  RenewContractInput,
} from "../../../shared/schemas/contract.schema.ts";
import type { ContractActionResult } from "../../../shared/types/contract.types.ts";
import type { Currency } from "../../../shared/types/currency.types.ts";
import { addDays } from "../../../shared/utils/contract.ts";
import { localDate } from "../../../shared/utils/date.ts";
import { AppError } from "../../errors/app-error.ts";
import { asDate, dayOf } from "../billing/billing.repository.ts";
import { snapshotAgreementForNewContract } from "../agreements/agreement.repository.ts";
import {
  activityRoom,
  audit,
  contractActivity,
  decimal,
  fixedFees,
  inScope,
  isUniqueViolation,
  keepsFee,
  lockContract,
  minorAmount,
  roomTaken,
  type ContractActor,
  type Tx,
} from "./contract.common.ts";
import { startRenewal } from "./contract.rollover.ts";

const done = (id: string, duplicate = false): ContractActionResult => ({
  id,
  duplicate,
  sample: false,
});

type Terms = Omit<ContractTermsInput, "version">;

const termColumns = (input: Terms, currency: Currency) => {
  if (minorAmount(input.rent, currency) <= 0n)
    throw new AppError("INVALID_INPUT");
  return {
    endDate: input.endDate ? asDate(input.endDate) : null,
    rent: decimal(input.rent, currency),
    electricityRate: input.electricityRate || null,
    waterRate: input.waterRate || null,
    electricityRateCurrency: input.electricityRate
      ? (input.currencies?.electricityRate ?? currency)
      : null,
    waterRateCurrency: input.waterRate
      ? (input.currencies?.waterRate ?? currency)
      : null,
    dueDay: input.dueDay ? Number(input.dueDay) : null,
    motorbikes: Number(input.motorbikes || 0),
    cars: Number(input.cars || 0),
  };
};

function terms(row: Contract) {
  return {
    startDate: row.startDate,
    endDate: row.endDate,
    rent: row.rent,
    currency: row.currency,
    electricityRate: row.electricityRate,
    waterRate: row.waterRate,
    electricityRateCurrency: row.electricityRateCurrency,
    waterRateCurrency: row.waterRateCurrency,
    dueDay: row.dueDay,
    motorbikes: row.motorbikes,
    cars: row.cars,
  };
}

function feeValues(fee?: ContractFee) {
  if (!fee) return undefined;
  const { amountMinor, currency, startsOn, endsOn } = fee;
  return { amountMinor, currency, startsOn, endsOn };
}

async function feeActivity(
  tx: Tx,
  actorId: string | null,
  contract: Parameters<typeof contractActivity>[2],
  previous: ContractFee[],
  current: ContractFee[],
) {
  const before = new Map(previous.map((row) => [row.id, row]));
  const after = new Map(current.map((row) => [row.id, row]));
  for (const recordId of new Set([...before.keys(), ...after.keys()])) {
    const oldFee = before.get(recordId);
    const newFee = after.get(recordId);
    const action = !oldFee
      ? "fee.create"
      : !newFee
        ? "fee.delete"
        : "fee.update";
    await contractActivity(tx, actorId, contract, action, {
      recordId,
      before: feeValues(oldFee),
      after: feeValues(newFee),
    });
  }
}

// Changes the terms used for months that are not billed yet. Issued invoices
// keep the amounts stored on them.
export function updateContract(
  db: PrismaClient,
  actor: ContractActor,
  id: string,
  { version, ...input }: ContractTermsInput,
) {
  return db.$transaction(async (tx) => {
    const contract = await lockContract(tx, actor, id);
    if (
      !["active", "scheduled"].includes(contract.status) ||
      contract.updatedAt.toISOString() !== version
    )
      throw new AppError("CONFLICT");
    const startDate = dayOf(contract.startDate);
    const endDate = input.endDate || null;
    if (endDate && endDate < startDate) throw new AppError("INVALID_INPUT");
    const except = [id, contract.renewedFromId ?? id];
    if (await roomTaken(tx, contract.roomId, startDate, endDate, except))
      throw new AppError("CONFLICT");
    const before = {
      endDate: contract.endDate ? dayOf(contract.endDate) : null,
      rent: contract.rent.toString(),
      electricityRate: contract.electricityRate?.toString() ?? null,
      waterRate: contract.waterRate?.toString() ?? null,
      electricityRateCurrency: contract.electricityRateCurrency,
      waterRateCurrency: contract.waterRateCurrency,
      dueDay: contract.dueDay,
      motorbikes: contract.motorbikes,
      cars: contract.cars,
      fees: contract.fees
        .filter((fee) => fee.kind !== "other")
        .map((fee) => `${fee.kind}:${fee.amountMinor}:${fee.currency}`),
    };
    const updated = await tx.contract.update({
      where: { id },
      data: termColumns(input, contract.currency),
    });
    for (const { kind, field, description } of fixedFees) {
      const currency = input.currencies?.[field] ?? contract.currency;
      const amountMinor = minorAmount(input[field], currency);
      if (!keepsFee(kind, input[field])) {
        await tx.contractFee.deleteMany({ where: { contractId: id, kind } });
        continue;
      }
      const { count } = await tx.contractFee.updateMany({
        where: { contractId: id, kind },
        data: { amountMinor, currency },
      });
      if (!count)
        await tx.contractFee.create({
          data: { contractId: id, kind, description, amountMinor, currency },
        });
    }
    const fees = await tx.contractFee.findMany({ where: { contractId: id } });
    await contractActivity(tx, actor.userId, contract, "contract.update", {
      before: terms(contract),
      after: terms(updated),
    });
    await feeActivity(tx, actor.userId, contract, contract.fees, fees);
    await audit(tx, actor.userId, "contract.update", id, {
      before,
      after: input,
    });
    return done(id);
  });
}

export function setCapacity(
  db: PrismaClient,
  actor: ContractActor,
  id: string,
  capacity: number | null,
) {
  return db.$transaction(async (tx) => {
    const contract = await lockContract(tx, actor, id);
    await tx.room.update({
      where: { id: contract.roomId },
      data: { capacity },
    });
    await contractActivity(tx, actor.userId, contract, "room.update", {
      recordId: contract.roomId,
      messageValues: { roomNumber: contract.room.unit },
      before: { capacity: contract.room.capacity },
      after: { capacity },
    });
    await audit(tx, actor.userId, "room.capacity", id, {
      roomId: contract.roomId,
      before: contract.room.capacity,
      after: capacity,
    });
    return done(id);
  });
}

// ---------------------------------------------------------------- renewal

// Creates the next contract, linked to this one. It waits as "scheduled"
// until its start date; the current one stays active until then.
export async function renewContract(
  db: PrismaClient,
  actor: ContractActor,
  id: string,
  input: RenewContractInput,
  today = localDate(),
): Promise<ContractActionResult> {
  try {
    return await db.$transaction(async (tx) => {
      const contract = await lockContract(tx, actor, id);
      const first = await tx.contract.findUnique({
        where: { id: input.requestKey },
        select: { renewedFromId: true },
      });
      if (first) {
        if (first.renewedFromId !== id) throw new AppError("CONFLICT");
        return done(input.requestKey, true);
      }
      if (contract.status !== "active" || contract.renewedBy)
        throw new AppError("CONFLICT");
      const { currency } = contract;
      const oldEnd = contract.endDate ? dayOf(contract.endDate) : null;
      // A contract without an end date ends the day before the renewal.
      const lastDay = oldEnd ?? addDays(input.startDate, -1);
      if (
        input.startDate <= lastDay ||
        lastDay < dayOf(contract.startDate) ||
        (!oldEnd && input.startDate <= today)
      )
        throw new AppError("INVALID_INPUT");
      if (
        await roomTaken(
          tx,
          contract.roomId,
          input.startDate,
          input.endDate || null,
          [id],
        )
      )
        throw new AppError("CONFLICT");
      if (!oldEnd) {
        const closed = await tx.contract.update({
          where: { id },
          data: { endDate: asDate(lastDay) },
        });
        await contractActivity(tx, actor.userId, contract, "contract.update", {
          before: { endDate: contract.endDate },
          after: { endDate: closed.endDate },
        });
      }
      const renewal = await tx.contract.create({
        include: { fees: true },
        data: {
          id: input.requestKey,
          roomId: contract.roomId,
          status: "scheduled",
          startDate: asDate(input.startDate),
          currency,
          ...termColumns(input, currency),
          renewedFromId: id,
          createdById: actor.userId,
          tenants: {
            create: contract.tenants.map(({ tenantId, isPrimary }) => ({
              tenantId,
              isPrimary,
            })),
          },
          fees: {
            create: [
              ...fixedFees
                .filter(({ kind, field }) => keepsFee(kind, input[field]))
                .map(({ kind, field, description }) => {
                  const feeCurrency = input.currencies?.[field] ?? currency;
                  return {
                    kind,
                    description,
                    amountMinor: minorAmount(input[field], feeCurrency),
                    currency: feeCurrency,
                  };
                }),
              ...contract.fees
                .filter((fee) => fee.kind === "other" && !fee.endsOn)
                .map(({ kind, description, amountMinor, currency }) => ({
                  kind,
                  description,
                  amountMinor,
                  currency,
                })),
            ],
          },
        },
      });
      const next = { ...renewal, room: contract.room };
      await snapshotAgreementForNewContract(
        tx,
        renewal.id,
        renewal.organizationId,
      );
      await contractActivity(tx, actor.userId, next, "contract.renew", {
        after: terms(renewal),
      });
      await feeActivity(tx, actor.userId, next, [], renewal.fees);
      await audit(tx, actor.userId, "contract.renew", id, {
        renewedBy: input.requestKey,
        startDate: input.startDate,
        endDate: input.endDate || null,
        rent: input.rent,
      });
      // The old contract may have run out already.
      if (input.startDate <= today) await startRenewal(tx, input.requestKey);
      return done(input.requestKey);
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError("CONFLICT");
    throw error;
  }
}

// -------------------------------------------------------------- occupants

const day = (value: string) => (value ? asDate(value) : null);

const tenantContact = { phone: true, email: true, birthDate: true } as const;
type TenantContact = Prisma.TenantGetPayload<{ select: typeof tenantContact }>;

function occupantValues(row: ContractOccupant, tenant?: TenantContact | null) {
  const { name, relationship, idNumber, stayFrom, movedOutOn } = row;
  return {
    name,
    relationship,
    idNumber,
    stayFrom,
    movedOutOn,
    contact: tenant ? tenant.phone : row.contact,
    email: tenant?.email,
    birthDate: tenant ? tenant.birthDate : row.birthDate,
  };
}

export async function addOccupant(
  db: PrismaClient,
  actor: ContractActor,
  id: string,
  { requestKey, ...input }: OccupantInput & { requestKey: string },
): Promise<ContractActionResult> {
  try {
    return await db.$transaction(async (tx) => {
      // The room lock makes two people adding at once count one after another.
      const contract = await lockContract(tx, actor, id);
      const first = await tx.contractOccupant.findUnique({
        where: { id: requestKey },
        select: { contractId: true },
      });
      if (first) {
        if (first.contractId !== id) throw new AppError("CONFLICT");
        return done(id, true);
      }
      if (contract.status !== "active") throw new AppError("CONFLICT");
      if (input.stayFrom < dayOf(contract.startDate))
        throw new AppError("INVALID_INPUT");
      const living = await tx.contractOccupant.count({
        where: { contractId: id, movedOutOn: null },
      });
      const { capacity } = contract.room;
      if (capacity !== null && living >= capacity)
        throw new AppError("CONFLICT");
      const added = await tx.contractOccupant.create({
        data: {
          id: requestKey,
          contractId: id,
          name: input.name,
          relationship: input.relationship,
          contact: input.contact || null,
          birthDate: day(input.birthDate),
          idNumber: input.idNumber || null,
          stayFrom: asDate(input.stayFrom),
          createdById: actor.userId,
        },
      });
      // Naming someone already counted at move-in adds nobody.
      await tx.roomAssignment.updateMany({
        where: { contractId: id, people: { lt: living + 1 } },
        data: { people: living + 1 },
      });
      await contractActivity(tx, actor.userId, contract, "occupant.add", {
        recordId: added.id,
        after: occupantValues(added),
      });
      await audit(tx, actor.userId, "occupant.add", id, {
        occupantId: requestKey,
      });
      return done(id);
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError("CONFLICT");
    throw error;
  }
}

async function occupantOf(
  tx: Prisma.TransactionClient,
  contractId: string,
  occupantId: string,
) {
  const occupant = await tx.contractOccupant.findFirst({
    where: { id: occupantId, contractId },
    include: { tenant: { select: tenantContact } },
  });
  if (!occupant) throw new AppError("NOT_FOUND");
  return occupant;
}

// The tenant's name stays as it is in the tenant record; their phone, email
// and birth date are saved there.
export function editOccupant(
  db: PrismaClient,
  actor: ContractActor,
  id: string,
  occupantId: string,
  input: OccupantInput,
) {
  return db.$transaction(async (tx) => {
    const contract = await lockContract(tx, actor, id);
    const occupant = await occupantOf(tx, id, occupantId);
    const { tenantId } = occupant;
    if (
      input.stayFrom < dayOf(contract.startDate) ||
      (occupant.movedOutOn && input.stayFrom > dayOf(occupant.movedOutOn))
    )
      throw new AppError("INVALID_INPUT");
    const updated = await tx.contractOccupant.update({
      where: { id: occupantId },
      data: {
        ...(tenantId
          ? {}
          : {
              name: input.name,
              relationship: input.relationship,
              contact: input.contact || null,
              birthDate: day(input.birthDate),
            }),
        ...(input.idNumber ? { idNumber: input.idNumber } : {}),
        stayFrom: asDate(input.stayFrom),
      },
    });
    const tenant = tenantId
      ? await tx.tenant.update({
          select: tenantContact,
          where: { id: tenantId },
          data: {
            phone: input.contact || null,
            email: input.email || null,
            birthDate: day(input.birthDate),
          },
        })
      : null;
    await contractActivity(tx, actor.userId, contract, "occupant.update", {
      recordId: occupantId,
      before: occupantValues(occupant, occupant.tenant),
      after: occupantValues(updated, tenant),
    });
    await audit(tx, actor.userId, "occupant.update", id, {
      occupantId,
      idChanged: !!input.idNumber,
    });
    return done(id);
  });
}

// Closes a stay and keeps the row. The main tenant leaves through checkout.
export function moveOutOccupant(
  db: PrismaClient,
  actor: ContractActor,
  id: string,
  occupantId: string,
  date: string,
  today = localDate(),
) {
  return db.$transaction(async (tx) => {
    const contract = await lockContract(tx, actor, id);
    const occupant = await occupantOf(tx, id, occupantId);
    const main = contract.tenants.some(
      (row) => row.isPrimary && row.tenantId === occupant.tenantId,
    );
    if (occupant.movedOutOn || main) throw new AppError("CONFLICT");
    if (date > today || date < dayOf(occupant.stayFrom))
      throw new AppError("INVALID_INPUT");
    const moved = await tx.contractOccupant.update({
      where: { id: occupantId },
      data: { movedOutOn: asDate(date) },
    });
    await tx.roomAssignment.updateMany({
      where: { contractId: id, people: { gt: 1 } },
      data: { people: { decrement: 1 } },
    });
    await contractActivity(tx, actor.userId, contract, "occupant.move_out", {
      recordId: occupantId,
      before: { movedOutOn: occupant.movedOutOn },
      after: { movedOutOn: moved.movedOutOn },
    });
    await audit(tx, actor.userId, "occupant.moveOut", id, { occupantId, date });
    return done(id);
  });
}

// Every look at a full ID number is written to the activity log.
export function revealIdNumber(
  db: PrismaClient,
  actor: ContractActor,
  id: string,
  occupantId: string,
) {
  return db.$transaction(async (tx) => {
    const occupant = await tx.contractOccupant.findFirst({
      where: {
        id: occupantId,
        contractId: id,
        contract: inScope(actor.propertyIds),
      },
      select: {
        idNumber: true,
        contract: {
          select: {
            id: true,
            number: true,
            room: { select: activityRoom },
          },
        },
      },
    });
    if (!occupant?.idNumber) throw new AppError("NOT_FOUND");
    await contractActivity(
      tx,
      actor.userId,
      occupant.contract,
      "occupant.reveal_id",
      {
        recordId: occupantId,
      },
    );
    await audit(tx, actor.userId, "occupant.revealId", id, { occupantId });
    return { idNumber: occupant.idNumber };
  });
}
