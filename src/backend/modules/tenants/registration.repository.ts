import { Prisma, type PrismaClient } from "@prisma/client";
import type { TenantRegistrationInput } from "../../../shared/schemas/tenant-registration.schema.ts";
import type {
  OpenMeter,
  RegistrationResult,
} from "../../../shared/types/tenant-registration.types.ts";
import { localDate } from "../../../shared/utils/date.ts";
import type { Currency } from "../../../shared/types/currency.types.ts";
import { listedRooms, rentable } from "../../database/rentals.ts";
import { AppError } from "../../errors/app-error.ts";
import { asDate, dayOf } from "../billing/billing.repository.ts";
import {
  decimalString,
  parseAmount,
} from "../tenant-ledger/tenant-ledger.calculator.ts";
import { fixedFees } from "../contracts/contract.common.ts";
import { deleteFile } from "../../integrations/storage/private-files.ts";
import {
  findUnassigned,
  personColumns,
  storePhoto,
} from "./person.repository.ts";
import { postDeposit } from "../tenant-ledger/tenant-ledger.posting.ts";
import {
  minorOf,
  recordPaymentIn,
} from "../tenant-ledger/tenant-ledger.repository.ts";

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
      ...listedRooms(propertyIds),
      maintenance: false,
      contracts: { none: { status: { in: ["active", "scheduled"] } } },
    },
    orderBy: [{ unit: "asc" }, { id: "asc" }],
    select: {
      id: true,
      unit: true,
      rent: true,
      defaultDeposit: true,
      currency: true,
      floor: {
        select: {
          property: { select: { id: true, name: true, depositMonths: true } },
        },
      },
      meters: openMeters,
    },
  });
  return rooms.map(
    ({ id, unit, rent, currency, floor, meters, defaultDeposit }) => {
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
        rent: decimalString(minorOf(rent, currency), currency).replace(
          /\.00$/,
          "",
        ),
        currency,
        propertyId: floor.property.id,
        property: floor.property.name,
        defaultDeposit: defaultDeposit?.toString() ?? null,
        depositMonths: floor.property.depositMonths?.toString() ?? null,
        electricity: meter("electricity"),
        water: meter("water"),
      };
    },
  );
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

// The contract, or the tenant when no room is chosen, takes the request key as
// its ID. A resubmitted form then finds the first registration instead of
// creating a second one.
async function existing(
  db: Tx | PrismaClient,
  { userId, propertyIds }: RegistrationActor,
  input: TenantRegistrationInput,
): Promise<RegistrationResult | null> {
  if (!input.roomId) {
    const saved = await db.tenant.findUnique({
      where: { id: input.requestKey },
      select: { name: true, propertyId: true },
    });
    if (!saved) return null;
    if (
      !saved.propertyId ||
      !propertyIds.includes(saved.propertyId) ||
      saved.name !== input.name
    )
      throw new AppError("CONFLICT");
    return withoutRoom(input.requestKey);
  }
  const contract = await db.contract.findUnique({
    where: { id: input.requestKey },
    select: {
      number: true,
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
    reference: contract.number,
    receipt: payment?.receipt?.number ?? null,
  };
}

const withoutRoom = (tenantId: string): RegistrationResult => ({
  tenantId,
  contractId: null,
  reference: null,
  receipt: null,
});

// Creates the person, or updates one saved earlier without a room.
async function savePerson(
  tx: Tx,
  actor: RegistrationActor,
  input: TenantRegistrationInput,
  propertyId: string,
  id?: string,
) {
  const data = { ...personColumns(input), propertyId };
  if (!input.tenantId) return tx.tenant.create({ data: { id, ...data } });
  // Two sessions cannot give the same person two rooms.
  await tx.$queryRaw`SELECT id FROM tenants WHERE id=${input.tenantId} FOR UPDATE`;
  if (!(await findUnassigned(tx, actor.propertyIds, input.tenantId)))
    throw new AppError("NOT_FOUND");
  return tx.tenant.update({ where: { id: input.tenantId }, data });
}

async function registerWithoutRoom(
  tx: Tx,
  actor: RegistrationActor,
  input: TenantRegistrationInput,
) {
  let { propertyId } = input;
  if (!propertyId) {
    const current =
      input.tenantId &&
      (await findUnassigned(tx, actor.propertyIds, input.tenantId));
    if (current) propertyId = current.propertyId!;
    else if (actor.propertyIds.length === 1) [propertyId] = actor.propertyIds;
    else throw new AppError("INVALID_INPUT");
  }
  if (!actor.propertyIds.includes(propertyId)) throw new AppError("NOT_FOUND");
  // Nobody new joins an archived property.
  if (
    !input.tenantId &&
    (await tx.property.count({
      where: { id: propertyId, archivedAt: { not: null } },
    }))
  )
    throw new AppError("CONFLICT");
  const { id } = await savePerson(
    tx,
    actor,
    input,
    propertyId,
    input.requestKey,
  );
  await tx.auditLog.create({
    data: {
      userId: actor.userId,
      action: input.tenantId ? "tenant.update" : "tenant.register",
      entity: "tenant",
      entityId: id,
      metadata: { propertyId, tenantId: id },
    },
  });
  return withoutRoom(id);
}

// Creates the tenant, contract, fees, opening readings, deposit and advance
// together. The ledger entries come from the deposit and payment records;
// rent, usage and fees reach the ledger later through monthly billing.
export async function registerTenant(
  db: PrismaClient,
  actor: RegistrationActor,
  input: TenantRegistrationInput,
  today = localDate(),
  photo: Uint8Array | null = null,
): Promise<RegistrationResult> {
  const previous = await existing(db, actor, input);
  if (previous) return previous;
  const { currency } = input;
  const decimal = (value: string) =>
    decimalString(parseAmount(value, currency), currency);
  let photoKey: string | null = null;
  let replaced: string | null = null;
  const addPhoto = async (tx: Tx, tenantId: string) => {
    if (!photo) return;
    const stored = await storePhoto(photo);
    photoKey = stored.photoKey;
    const before = await tx.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      select: { photoKey: true },
    });
    replaced = before.photoKey;
    await tx.tenant.update({ where: { id: tenantId }, data: stored });
  };
  try {
    const result = await db.$transaction(
      async (tx) => {
        if (!input.roomId) {
          const saved = await registerWithoutRoom(tx, actor, input);
          await addPhoto(tx, saved.tenantId);
          return saved;
        }
        // Serialize registrations so two sessions cannot claim one vacancy.
        const [room] = await tx.$queryRaw<
          {
            id: string;
            rent: Prisma.Decimal;
            currency: Currency;
            propertyId: string;
          }[]
        >`
 SELECT r.id, r.rent, r.currency, f.property_id AS "propertyId" FROM rooms r JOIN floors f ON f.id=r.floor_id
 WHERE r.id=${input.roomId} AND f.property_id = ANY(${[...actor.propertyIds]}::text[])
 FOR UPDATE OF r`;
        if (!room) throw new AppError("NOT_FOUND");
        const usesMoney =
          currency !== room.currency ||
          parseAmount(input.rent, currency) !== minorOf(room.rent, currency) ||
          input.fees.length > 0 ||
          /[1-9]/.test(input.motorbikes + input.cars) ||
          !!input.deposit ||
          !!input.advance;
        if (usesMoney && !actor.moneyPropertyIds.includes(room.propertyId))
          throw new AppError("FORBIDDEN");
        // Read after the lock: the room may be under maintenance, or its
        // property just archived.
        if (!(await rentable(tx, room.id))) throw new AppError("CONFLICT");
        const startDate = asDate(input.startDate);
        // Adjacent stays may share a boundary day; overlapping ones may not.
        const taken = await tx.contract.count({
          where: {
            roomId: room.id,
            OR: [
              { status: { in: ["active", "scheduled"] } },
              {
                status: { in: ["expired", "terminated"] },
                endDate: { gt: startDate },
              },
            ],
          },
        });
        if (taken) throw new AppError("CONFLICT");
        const tenant = await savePerson(tx, actor, input, room.propertyId);
        await addPhoto(tx, tenant.id);
        const contract = await tx.contract.create({
          data: {
            id: input.requestKey,
            roomId: room.id,
            status: "active",
            startDate,
            endDate: input.endDate ? asDate(input.endDate) : null,
            rent: decimal(input.rent),
            currency,
            motorbikes: Number(input.motorbikes || 0),
            cars: Number(input.cars || 0),
            createdById: actor.userId,
            tenants: {
              create: {
                isPrimary: true,
                tenantId: tenant.id,
              },
            },
            fees: {
              create: input.fees.map((fee) => ({
                kind: fee.kind,
                description:
                  fixedFees.find((item) => item.kind === fee.kind)
                    ?.description ?? fee.description,
                amountMinor: parseAmount(fee.amount, currency),
                currency,
                startsOn: startDate,
              })),
            },
          },
          select: {
            id: true,
            number: true,
            startDate: true,
            tenants: { select: { tenantId: true } },
          },
        });
        const { tenantId } = contract.tenants[0];
        for (const utility of ["electricity", "water"] as const)
          await openMeter(
            tx,
            room.id,
            utility,
            input[utility],
            input.startDate,
          );
        if (input.deposit) {
          const deposit = await tx.deposit.create({
            data: {
              contractId: contract.id,
              amount: decimal(input.deposit),
              currency,
              receivedAt: new Date(today + "T12:00:00+07:00"),
              method: input.method,
              reference: input.reference || null,
              createdById: actor.userId,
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
          reference: contract.number,
          receipt: payment?.receipt ?? null,
        };
      },
      { timeout: 15000 },
    );
    if (replaced) await deleteFile(replaced);
    return result;
  } catch (error) {
    // Nothing refers to the file, so do not leave it behind.
    if (photoKey) await deleteFile(photoKey);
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
