import type { PrismaClient } from "@prisma/client";
import type { MoveInInput } from "../../../shared/schemas/room-assignment.schema.ts";
import type { AssignmentResult } from "../../../shared/types/room-assignment.types.ts";
import { lastDayAfter } from "../../../shared/utils/contract.ts";
import { localDate } from "../../../shared/utils/date.ts";
import { logActivity } from "../audit-logs/activity.service.ts";
import { AppError } from "../../errors/app-error.ts";
import { findUnassigned, toPerson } from "../tenants/person.repository.ts";
import { registerTenant } from "../tenants/registration.repository.ts";
import { audit, linkReadings, meterSerials } from "./assignment.common.ts";

type Actor = { userId: string; propertyIds: readonly string[] };

const received = (value: string) => (/[1-9]/.test(value) ? value : "");

export async function moveIn(
  db: PrismaClient,
  actor: Actor,
  input: MoveInInput,
  today = localDate(),
): Promise<AssignmentResult> {
  const { requestKey, roomId, tenantId, startDate, people } = input;
  const { propertyIds } = actor;
  const first = await db.contract.findUnique({
    where: { id: requestKey },
    select: { roomId: true },
  });
  // The form was sent twice.
  if (first) {
    if (first.roomId !== roomId) throw new AppError("CONFLICT");
    return { contractId: requestKey, duplicate: true };
  }
  if (startDate > today) throw new AppError("INVALID_INPUT");
  const room = await db.room.findFirst({
    where: { id: roomId, floor: { propertyId: { in: [...propertyIds] } } },
    select: { currency: true },
  });
  if (!room) throw new AppError("NOT_FOUND");
  const waiting = tenantId
    ? await findUnassigned(db, propertyIds, tenantId)
    : null;
  if (tenantId && !waiting) throw new AppError("NOT_FOUND");
  const person = waiting
    ? toPerson(waiting)
    : {
        tenantId: "",
        name: input.name,
        nameKm: input.nameKm,
        language: "both" as const,
        phone: input.phone,
        email: "",
        gender: "" as const,
        birthDate: "",
        emergency: { name: "", relationship: "", phone: "" },
      };
  const serials = await meterSerials(db, roomId);
  try {
    const saved = await registerTenant(
      db,
      { ...actor, moneyPropertyIds: propertyIds },
      {
        ...person,
        requestKey,
        roomId,
        propertyId: "",
        startDate,
        endDate: lastDayAfter(startDate, input.months),
        rent: input.rent,
        currency: room.currency,
        electricity: { serial: serials.electricity, value: input.electricity },
        water: { serial: serials.water, value: input.water },
        fees: [],
        motorbikes: "",
        cars: "",
        deposit: received(input.deposit),
        advance: received(input.advance),
        method: input.method,
        reference: "",
      },
      today,
      null,
      async (tx, { contractId }) => {
        const { capacity, floor } = await tx.room.findUniqueOrThrow({
          where: { id: roomId },
          select: { capacity: true, floor: { select: { propertyId: true } } },
        });
        if (capacity !== null && people > capacity)
          throw new AppError("ROOM_TOO_SMALL");
        const { id } = await tx.roomAssignment.update({
          where: { contractId },
          data: { people },
        });
        await linkReadings(tx, roomId, startDate, id);
        const after = {
          contractId,
          roomId,
          people,
          startDate,
          deposit: received(input.deposit) || null,
          advance: received(input.advance) || null,
        };
        await audit(tx, actor.userId, "assignment.move_in", id, after);
        await logActivity(tx, {
          actorId: actor.userId,
          action: "assignment.move_in",
          propertyId: floor.propertyId,
          recordId: id,
          before: {},
          after,
        });
      },
    );
    return { contractId: saved.contractId!, duplicate: false };
  } catch (error) {
    if (!(error instanceof AppError) || error.code !== "CONFLICT") throw error;
    // Say why: someone else took the room, or it is being repaired.
    const now = await db.room.findUniqueOrThrow({
      where: { id: roomId },
      select: {
        maintenance: true,
        contracts: {
          where: { status: { in: ["active", "scheduled"] } },
          select: { id: true },
        },
      },
    });
    if (now.contracts.length) throw new AppError("ROOM_OCCUPIED");
    if (now.maintenance) throw new AppError("ROOM_MAINTENANCE");
    throw error;
  }
}
