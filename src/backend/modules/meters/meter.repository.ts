import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  ReplaceMeterInput,
  SaveReadingsInput,
  UtilityKind,
} from "../../../shared/schemas/meter-reading.schema.ts";
import type {
  ReadingOutcome,
  SaveReadingsResult,
} from "../../../shared/types/meter-reading.types.ts";
import { AppError } from "../../errors/app-error.ts";
import {
  asDate,
  dayOf,
  loadContracts,
  periodDates,
  type Db,
} from "../billing/billing.repository.ts";
import { subtract } from "../billing/billing.calculator.ts";
import { isUniqueViolation } from "../contracts/contract.common.ts";

export type MeterActor = { userId: string; propertyIds: readonly string[] };
type Entry = SaveReadingsInput["readings"][number];
type Result = SaveReadingsResult["results"][number];

const letters = { electricity: "E", water: "W" } as const;
const below = (a: string, b: string) => subtract(a, b).units < 0n;

// Readings, replacements and registrations of one room wait for each other.
async function lockRoom(
  tx: Db,
  propertyIds: readonly string[],
  roomId: string,
) {
  const [room] = await tx.$queryRaw<
    { id: string; unit: string; propertyId: string }[]
  >`
 SELECT r.id, r.unit, f.property_id AS "propertyId" FROM rooms r JOIN floors f ON f.id=r.floor_id
 WHERE r.id=${roomId} AND f.property_id = ANY(${[...propertyIds]}::text[])
 FOR UPDATE OF r`;
  if (!room) throw new AppError("NOT_FOUND");
  return room;
}

// Serials are unique within a property, so a made-up one takes the next free.
async function freeSerial(tx: Db, propertyId: string, base: string) {
  const used = new Set(
    (
      await tx.meter.findMany({
        where: { propertyId, serial: { startsWith: base } },
        select: { serial: true },
      })
    ).map((row) => row.serial),
  );
  if (!used.has(base)) return base;
  let next = 2;
  while (used.has(`${base}-${next}`)) next++;
  return `${base}-${next}`;
}

async function audit(
  tx: Db,
  actor: MeterActor,
  action: string,
  entityId: string,
  metadata: Prisma.InputJsonObject,
) {
  await tx.auditLog.create({
    data: { userId: actor.userId, action, entity: "meter", entityId, metadata },
  });
}

async function saveOne(
  tx: Db,
  actor: MeterActor,
  period: string,
  entry: Entry,
  today: string,
): Promise<{ outcome: ReadingOutcome; limit?: string }> {
  const { value, utility } = entry;
  const found = await tx.contract.findFirst({
    where: {
      id: entry.contractId,
      room: { floor: { propertyId: { in: [...actor.propertyIds] } } },
    },
    select: { roomId: true },
  });
  if (!found) throw new AppError("NOT_FOUND");
  const room = await lockRoom(tx, actor.propertyIds, found.roomId);
  const [contract] = await loadContracts(tx, actor.propertyIds, period, [
    entry.contractId,
  ]);
  if (!contract) return { outcome: "tooEarly" };
  if (contract.invoice) return { outcome: "billed" };
  if (contract[utility].flat) return { outcome: "failed" };
  const { start, end } = periodDates(period);
  // The day of the entry, but never after the month or the tenant's last day.
  const day = [today, dayOf(end), contract.endDate ?? "9999-12-31"].sort()[0];
  if (day <= contract.startDate || day < dayOf(start))
    return { outcome: "tooEarly" };

  let meterId = contract[utility].meters.find((row) => !row.removed)?.meterId;
  // A new meter reads zero when the tenant moves in, or before this month.
  const opening = async (id: string) => {
    const before = new Date(start.getTime() - 864e5);
    const from =
      contract.startDate > dayOf(before) ? asDate(contract.startDate) : before;
    await tx.meterReading.create({
      data: { meterId: id, readingDate: from, value: "0" },
    });
  };
  if (!meterId) {
    if (!entry.newMeter) return { outcome: "needsStart" };
    const meter = await tx.meter.create({
      data: {
        roomId: room.id,
        utility,
        serial: await freeSerial(
          tx,
          room.propertyId,
          `${letters[utility]}-${room.unit}`,
        ),
      },
    });
    meterId = meter.id;
    await opening(meterId);
  }
  const near = (
    readingDate: Prisma.DateTimeFilter,
    order: "asc" | "desc" = "desc",
  ) =>
    tx.meterReading.findFirst({
      where: { meterId, readingDate },
      orderBy: { readingDate: order },
    });
  const known = contract[utility].meters.find((row) => row.meterId === meterId);
  // A second entry in the same month corrects the first one.
  const saved =
    known?.current != null ? await near({ gte: start, lte: end }) : null;
  const readingDate = saved?.readingDate ?? asDate(day);
  let previous = await near({ lt: readingDate });
  if (!previous) {
    if (!entry.newMeter) return { outcome: "needsStart" };
    await opening(meterId);
    previous = await near({ lt: readingDate });
  }
  const floor = previous!.value.toString();
  if (below(value, floor)) return { outcome: "lower", limit: floor };
  const next = await near({ gt: readingDate }, "asc");
  if (next && below(next.value.toString(), value))
    return { outcome: "higher", limit: next.value.toString() };
  if (saved) {
    if (saved.value.equals(value)) return { outcome: "unchanged" };
    await tx.meterReading.update({ where: { id: saved.id }, data: { value } });
  } else {
    // The day already holds an opening reading.
    if (await near({ equals: readingDate })) return { outcome: "tooEarly" };
    await tx.meterReading.create({ data: { meterId, readingDate, value } });
  }
  await audit(tx, actor, "meter.reading", meterId, {
    period,
    utility,
    value,
    before: saved?.value.toString() ?? null,
  });
  return { outcome: "saved" };
}

// Each reading is saved on its own, so one wrong number does not lose the
// others. The answer names the ones to look at again.
export async function saveReadings(
  db: PrismaClient,
  actor: MeterActor,
  input: SaveReadingsInput,
  today: string,
  onError: (error: unknown) => void = () => {},
): Promise<SaveReadingsResult> {
  const results: Result[] = [];
  for (const entry of input.readings) {
    const { contractId, utility } = entry;
    try {
      const result = await db.$transaction((tx) =>
        saveOne(tx, actor, input.period, entry, today),
      );
      results.push({ contractId, utility, ...result });
    } catch (error) {
      if (!(error instanceof AppError)) onError(error);
      results.push({ contractId, utility, outcome: "failed" });
    }
  }
  return { results };
}

// Closes the old meter with its last number and starts the new one on the same
// day. The month's usage is then the sum of both.
export async function replaceMeter(
  db: PrismaClient,
  actor: MeterActor,
  meterId: string,
  input: ReplaceMeterInput,
  today: string,
) {
  const { date, finalValue, startValue } = input;
  if (date > today) throw new AppError("INVALID_INPUT");
  const day = asDate(date);
  try {
    return await db.$transaction(async (tx) => {
      const found = await tx.meter.findUnique({ where: { id: meterId } });
      if (!found) throw new AppError("NOT_FOUND");
      const room = await lockRoom(tx, actor.propertyIds, found.roomId);
      const meter = await tx.meter.findUniqueOrThrow({
        where: { id: meterId },
        include: { readings: { orderBy: { readingDate: "desc" }, take: 1 } },
      });
      if (meter.removedOn) throw new AppError("CONFLICT");
      // The month's invoice already counted this meter.
      const billed = await tx.invoice.count({
        where: {
          contract: {
            roomId: room.id,
            startDate: { lte: day },
            OR: [{ endDate: null }, { endDate: { gte: day } }],
          },
          period: asDate(date.slice(0, 7) + "-01"),
          status: { in: ["draft", "issued", "paid"] },
        },
      });
      if (billed) throw new AppError("CONFLICT");
      const [last] = meter.readings;
      if (
        last &&
        (last.readingDate > day || below(finalValue, last.value.toString()))
      )
        throw new AppError("INVALID_INPUT");
      if (last?.readingDate.getTime() !== day.getTime())
        await tx.meterReading.create({
          data: { meterId, readingDate: day, value: finalValue },
        });
      else if (!last.value.equals(finalValue)) throw new AppError("CONFLICT");
      await tx.meter.update({
        where: { id: meterId },
        data: { removedOn: day },
      });
      const utility: UtilityKind = meter.utility;
      const next = await tx.meter.create({
        data: {
          roomId: room.id,
          utility,
          serial:
            input.serial ||
            (await freeSerial(
              tx,
              room.propertyId,
              `${letters[utility]}-${room.unit}`,
            )),
          installedOn: day,
          readings: { create: { readingDate: day, value: startValue } },
        },
      });
      await audit(tx, actor, "meter.replace", next.id, {
        replaced: meterId,
        utility,
        date,
        finalValue,
        startValue,
      });
      return { id: next.id, serial: next.serial };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError("CONFLICT");
    throw error;
  }
}
