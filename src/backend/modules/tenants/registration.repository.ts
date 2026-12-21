import { Prisma, type PrismaClient } from "@prisma/client";
import type { TenantRegistrationInput } from "../../../shared/schemas/tenant-registration.schema.ts";
import type {
  OpenMeter,
  RegistrationResult,
} from "../../../shared/types/tenant-registration.types.ts";
import { localDate } from "../../../shared/utils/date.ts";
import { AppError } from "../../errors/app-error.ts";
import { asDate, contractReference, dayOf } from "../billing/billing.repository.ts";
import {
  decimalString,
  parseAmount,
} from "../tenant-ledger/tenant-ledger.calculator.ts";
import { postDeposit } from "../tenant-ledger/tenant-ledger.posting.ts";
import { recordPaymentIn } from "../tenant-ledger/tenant-ledger.repository.ts";

type Tx = Prisma.TransactionClient;
type Utility = "electricity" | "water";
export type RegistrationActor = {
  userId: string | null;
  // Properties where the actor may register tenants, and those where the
  // actor may also set terms and record money.
  propertyIds: readonly string[];
  moneyPropertyIds: readonly string[];
};

const openMeters = {
  where: { removedOn: null },
  orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  select: {
    id: true,
    serial: true,
    utility: true,
    readings: {
      orderBy: { readingDate: "desc" },
      take: 1,
      select: { value: true, readingDate: true },
    },
  },
} satisfies Prisma.Room$metersArgs;

export async function vacantRooms(
  db: PrismaClient,
  propertyIds: readonly string[],
) {
  const rooms = await db.room.findMany({
    where: {
      floor: { propertyId: { in: [...propertyIds] } },
      contracts: { none: { status: "active" } },
    },
    orderBy: [{ unit: "asc" }, { id: "asc" }],
    select: {
      id: true,
      unit: true,
      rent: true,
      floor: { select: { property: { select: { id: true, name: true } } } },
      meters: openMeters,
    },
  });
  return rooms.map(({ id, unit, rent, floor, meters }) => {
    const meter = (utility: Utility): OpenMeter | null => {
      const found = meters.find((row) => row.utility === utility);
      const last = found?.readings[0];
      return found
        ? {
            serial: found.serial,
            value: last?.value.toString() ?? null,
            date: last ? dayOf(last.readingDate) : null,
          }
        : null;
    };
    return {
      id,
      unit,
      rent,
      propertyId: floor.property.id,
      property: floor.property.name,
      electricity: meter("electricity"),
      water: meter("water"),
    };
  });
}

// Records the reading a new tenant starts from. Uses the meter in service or
// installs one, and rejects a reading below the last one.
async function openMeter(
  tx: Tx,
  roomId: string,
  utility: Utility,
  { serial, value }: TenantRegistrationInput[Utility],
  date: string,
) {
  if (!value) return;
  const { meters } = await tx.room.findUniqueOrThrow({
    where: { id: roomId },
    select: { meters: openMeters },
  });
  const meter = meters.find((row) => row.utility === utility);
  const readingDate = asDate(date);
  if (!meter) {
    if (!serial) throw new AppError("INVALID_INPUT");
    await tx.meter.create({
      data: {
        roomId,
        utility,
        serial,
        installedOn: readingDate,
        readings: { create: { readingDate, value } },
      },
    });
    return;
  }
  const last = meter.readings[0];
  if (last) {
    // A reading taken on the same day is accepted only when it agrees.
    if (last.readingDate.getTime() === readingDate.getTime()) {
      if (last.value.equals(value)) return;
      throw new AppError("CONFLICT");
    }
    if (last.readingDate > readingDate || last.value.greaterThan(value))
      throw new AppError("INVALID_INPUT");
  }
  await tx.meterReading.create({
    data: { meterId: meter.id, readingDate, value },
  });
}

// The contract takes the request key as its ID, so a resubmitted form finds
// the first registration instead of creating a second one.
async function existing(
  db: Tx | PrismaClient,
  { userId, propertyIds }: RegistrationActor,
  input: TenantRegistrationInput,
): Promise<RegistrationResult | null> {
  const contract = await db.contract.findUnique({
    where: { id: input.requestKey },
    select: {
      startDate: true,
      roomId: true,
      room: { select: { floor: { select: { propertyId: true } } } },
      tenants: { select: { tenantId: true, tenant: true } },
    },
  });
  if (!contract) return null;
  const [occupant] = contract.tenants;
  if (
    !userId ||
    !propertyIds.includes(contract.room.floor.propertyId) ||
    contract.roomId !== input.roomId ||
    occupant?.tenant.name !== input.name
  )
    throw new AppError("CONFLICT");
  const payment = await db.payment.findUnique({
    where: { requestKey: input.requestKey },
    select: { receipt: { select: { number: true } } },
  });
  return {
    tenantId: occupant.tenantId,
    contractId: input.requestKey,
    reference: contractReference(input.requestKey, contract.startDate),
    receipt: payment?.receipt?.number ?? null,
  };
}

// Creates the tenant, contract, fees, opening readings, deposit and advance
// together. The ledger entries come from the deposit and payment records;
// rent, usage and fees reach the ledger later through monthly billing.
export async function registerTenant(
  db: PrismaClient,
  actor: RegistrationActor,
  input: TenantRegistrationInput,
  today = localDate(),
): Promise<RegistrationResult> {
  const previous = await existing(db, actor, input);
  if (previous) return previous;
  const { currency } = input;
  const decimal = (value: string) =>
    decimalString(parseAmount(value, currency), currency);
  try {
    return await db.$transaction(
      async (tx) => {
        // Serialize registrations so two sessions cannot claim one vacancy.
        const [room] = await tx.$queryRaw<
          { id: string; rent: number; propertyId: string }[]
        >`
 SELECT r.id, r.rent, f.property_id AS "propertyId" FROM rooms r JOIN floors f ON f.id=r.floor_id
 WHERE r.id=${input.roomId} AND f.property_id = ANY(${[...actor.propertyIds]}::text[])
 FOR UPDATE OF r`;
        if (!room) throw new AppError("NOT_FOUND");
        const usesMoney =
          currency !== "USD" ||
          parseAmount(input.rent, currency) !== BigInt(room.rent) * 100n ||
          input.fees.length > 0 ||
          !!input.deposit ||
          !!input.advance;
        if (usesMoney && !actor.moneyPropertyIds.includes(room.propertyId))
          throw new AppError("FORBIDDEN");
        const startDate = asDate(input.startDate);
        // Adjacent stays may share a boundary day; overlapping ones may not.
        const taken = await tx.contract.count({
          where: {
            roomId: room.id,
            OR: [
              { status: "active" },
              {
                status: { in: ["expired", "terminated"] },
                endDate: { gt: startDate },
              },
            ],
          },
        });
        if (taken) throw new AppError("CONFLICT");
        const contract = await tx.contract.create({
          data: {
            id: input.requestKey,
            roomId: room.id,
            status: "active",
            startDate,
            endDate: input.endDate ? asDate(input.endDate) : null,
            rent: decimal(input.rent),
            currency,
            tenants: {
              create: {
                isPrimary: true,
                tenant: {
                  create: {
                    name: input.name,
                    phone: input.phone || null,
                    email: input.email || null,
                  },
                },
              },
            },
            fees: {
              create: input.fees.map((fee) => ({
                description: fee.description,
                amountMinor: parseAmount(fee.amount, currency),
                currency,
                startsOn: startDate,
              })),
            },
          },
          select: { id: true, tenants: { select: { tenantId: true } } },
        });
        const { tenantId } = contract.tenants[0];
        for (const utility of ["electricity", "water"] as const)
          await openMeter(tx, room.id, utility, input[utility], input.startDate);
        if (input.deposit) {
          const deposit = await tx.deposit.create({
            data: {
              contractId: contract.id,
              amount: decimal(input.deposit),
              currency,
              receivedAt: new Date(today + "T12:00:00+07:00"),
            },
          });
          for (const kind of ["required", "received"] as const)
            await postDeposit(
              tx,
              deposit.id,
              { kind, date: today },
              actor.userId,
            );
        }
        const payment = input.advance
          ? await recordPaymentIn(tx, actor.userId, [room.propertyId], {
              tenantId,
              amount: input.advance,
              currency,
              method: input.method,
              date: today,
              reference: input.reference || undefined,
              requestKey: input.requestKey,
            })
          : null;
        await tx.auditLog.create({
          data: {
            userId: actor.userId,
            action: "tenant.register",
            entity: "contract",
            entityId: contract.id,
            metadata: {
              propertyId: room.propertyId,
              roomId: room.id,
              tenantId,
              currency,
              rent: input.rent,
              fees: input.fees.length,
              deposit: input.deposit || null,
              advance: input.advance || null,
            },
          },
        });
        return {
          tenantId,
          contractId: contract.id,
          reference: contractReference(contract.id, startDate),
          receipt: payment?.receipt ?? null,
        };
      },
      { timeout: 15000 },
    );
  } catch (error) {
    // Two identical requests raced: return what the first one saved.
    const saved = await existing(db, actor, input);
    if (saved) return saved;
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      throw new AppError("CONFLICT");
    throw error;
  }
}
