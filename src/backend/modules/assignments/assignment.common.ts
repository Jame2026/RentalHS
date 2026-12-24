import type { Prisma } from "@prisma/client";
import { asDate } from "../billing/billing.repository.ts";
import type { Tx } from "../contracts/contract.common.ts";
import { freeSerial } from "../meters/meter.repository.ts";
import { openMeter } from "../tenants/registration.repository.ts";

export const audit = (
  tx: Tx,
  userId: string | null,
  action: string,
  assignmentId: string,
  metadata: Prisma.InputJsonObject,
) =>
  tx.auditLog.create({
    data: {
      userId,
      action,
      entity: "assignment",
      entityId: assignmentId,
      metadata,
    },
  });

export const linkReadings = (
  tx: Tx,
  roomId: string,
  date: string,
  assignmentId: string,
) =>
  tx.meterReading.updateMany({
    where: { meter: { roomId }, readingDate: asDate(date) },
    data: { assignmentId },
  });

const letters = { electricity: "E", water: "W" } as const;

// The next free serial for a room that has no meter of a kind yet.
export async function meterSerials(tx: Tx, roomId: string) {
  const { unit, floor } = await tx.room.findUniqueOrThrow({
    where: { id: roomId },
    select: { unit: true, floor: { select: { propertyId: true } } },
  });
  const serial = (kind: keyof typeof letters) =>
    freeSerial(tx, floor.propertyId, `${letters[kind]}-${unit}`);
  return {
    electricity: await serial("electricity"),
    water: await serial("water"),
  };
}

// The readings a tenant starts from. A number below the last one is refused.
export async function openReadings(
  tx: Tx,
  roomId: string,
  values: { electricity: string; water: string },
  date: string,
) {
  const serials = await meterSerials(tx, roomId);
  for (const kind of ["electricity", "water"] as const)
    await openMeter(
      tx,
      roomId,
      kind,
      { serial: serials[kind], value: values[kind] },
      date,
    );
}
