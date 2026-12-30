import type { Currency, Prisma, PrismaClient } from "@prisma/client";
import type { Rental } from "../../shared/schemas/room.schema.ts";
import type { TenantUpdate } from "../modules/tenants/tenant.types.ts";
import { localDate } from "../../shared/utils/date.ts";
import { movesInOn, roomStatus } from "../../shared/utils/room.ts";
import { logActivity } from "../modules/audit-logs/activity.service.ts";
import { recordRoomStatus } from "./room-status.ts";
import { minorOf } from "../modules/tenant-ledger/tenant-ledger.repository.ts";

const select = {
  id: true,
  unit: true,
  rent: true,
  currency: true,
  maintenance: true,
  capacity: true,
  coverImageUrl: true,
  roomType: { select: { name: true } },
  floor: {
    select: {
      number: true,
      propertyId: true,
      property: { select: { name: true } },
    },
  },
  contracts: {
    where: { status: "active" },
    select: {
      id: true,
      startDate: true,
      tenants: {
        orderBy: [{ isPrimary: "desc" }, { tenantId: "asc" }],
        select: { tenant: { select: { id: true, name: true, nameKm: true } } },
      },
    },
  },
} satisfies Prisma.RoomSelect;
type Unit = Prisma.RoomGetPayload<{ select: typeof select }>;

function asRental(
  room: Unit,
  ledgerIn: readonly string[] = [],
  editableIn: readonly string[] = [],
): Rental {
  const { id, unit, rent, currency, maintenance } = room;
  const [contract] = room.contracts;
  const contractStart = contract?.startDate.toISOString().slice(0, 10) ?? null;
  const tenant = contract?.tenants[0]?.tenant;
  return {
    id,
    unit,
    property: room.floor.property.name,
    floor: room.floor.number,
    type: room.roomType?.name ?? null,
    coverImageUrl: room.coverImageUrl,
    capacity: room.capacity,
    tenant: tenant?.name ?? "",
    ...(tenant?.nameKm ? { tenantKm: tenant.nameKm } : {}),
    ...(tenant && ledgerIn.includes(room.floor.propertyId)
      ? { ledgerTenantId: tenant.id }
      : {}),
    rentMinor: minorOf(rent, currency).toString(),
    currency,
    status: roomStatus({ contractStart, maintenance }),
    movesIn: movesInOn(contractStart),
    ...(editableIn.includes(room.floor.propertyId) ? { canEdit: true } : {}),
  };
}

function today() {
  return new Date(localDate() + "T00:00:00Z");
}

export function newContract(
  name: string,
  { rent, currency }: { rent: Prisma.Decimal | string; currency: Currency },
  createdById: string | null = null,
) {
  return {
    status: "active" as const,
    startDate: today(),
    createdById,
    rent,
    currency,
    tenants: { create: { isPrimary: true, tenant: { create: { name } } } },
  };
}

const inProperties = (propertyIds: readonly string[]) => ({
  propertyId: { in: [...propertyIds] },
});

export const listedRooms = (propertyIds: readonly string[]) =>
  ({
    archivedAt: null,
    floor: { ...inProperties(propertyIds), property: { archivedAt: null } },
  }) satisfies Prisma.RoomWhereInput;

export async function rentable(tx: Prisma.TransactionClient, roomId: string) {
  const count = await tx.room.count({
    where: {
      id: roomId,
      maintenance: false,
      archivedAt: null,
      floor: { property: { archivedAt: null } },
    },
  });
  return count > 0;
}

export function createRentalStore(db: PrismaClient) {
  return {
    async list(
      propertyIds: readonly string[],
      ledgerIn: readonly string[] = [],
      editableIn: readonly string[] = [],
    ) {
      const rooms = await db.room.findMany({
        where: listedRooms(propertyIds),
        select,
        orderBy: [{ unit: "asc" }, { id: "asc" }],
      });
      return rooms.map((room) => asRental(room, ledgerIn, editableIn));
    },
    // Active contracts that started on or after the given date.
    async countNewContracts(propertyIds: readonly string[], since: Date) {
      return db.contract.count({
        where: {
          status: "active",
          startDate: { gte: since },
          room: { floor: inProperties(propertyIds) },
        },
      });
    },
    async find(id: string, propertyIds: readonly string[]) {
      const room = await db.room.findFirst({
        where: { id, floor: inProperties(propertyIds) },
        select,
      });
      return room ? asRental(room) : null;
    },
    async changeTenant(
      { where, data }: TenantUpdate,
      propertyIds: readonly string[],
      userId: string | null = null,
    ) {
      return db.$transaction(async (tx) => {
        // Serialize assignments so two sessions cannot claim the same vacancy.
        const locked = await tx.$queryRaw<{ id: string }[]>`
 SELECT r.id FROM rooms r JOIN floors f ON f.id=r.floor_id
 WHERE r.id=${where.id} AND f.property_id = ANY(${[...propertyIds]}::text[])
 FOR UPDATE OF r`;
        if (!locked.length) return 0;
        const room = await tx.room.findUniqueOrThrow({
          where: { id: where.id },
          select,
        });
        const active = room.contracts[0];
        if (asRental(room).tenant !== where.tenant) return 0;
        if (!active) {
          if (!data.tenant) return 1;
          if (!(await rentable(tx, room.id))) return 0;
          await recordRoomStatus(tx, [room.id], userId, () =>
            tx.contract.create({
              data: {
                roomId: room.id,
                ...newContract(data.tenant, room, userId),
              },
            }),
          );
          return 1;
        }
        if (active.tenants.length !== 1) return 0;
        const tenantEvent = {
          actorId: userId,
          action: "tenant.update",
          propertyId: room.floor.propertyId,
          recordId: active.tenants[0].tenant.id,
        };
        if (!data.tenant) {
          const endDate = today();
          if (endDate < active.startDate) return 0;
          const { endDate: agreed } = await tx.contract.findUniqueOrThrow({
            where: { id: active.id },
            select: { endDate: true },
          });
          await recordRoomStatus(tx, [room.id], userId, () =>
            tx.contract.update({
              where: { id: active.id },
              data: { status: "terminated", endDate },
            }),
          );
          // The end date is replaced, so the agreed one is kept here.
          await tx.auditLog.create({
            data: {
              userId,
              action: "contract.end",
              entity: "contract",
              entityId: active.id,
              metadata: {
                agreedEndDate: agreed?.toISOString().slice(0, 10) ?? null,
              },
            },
          });
          await logActivity(tx, {
            ...tenantEvent,
            before: { roomId: room.id, contractId: active.id },
            after: { roomId: null, contractId: null },
          });
          await tx.contract.updateMany({
            where: { renewedFromId: active.id, status: "scheduled" },
            data: { status: "draft" },
          });
          return 1;
        }
        if (data.tenant === where.tenant) return 1;
        const result = await tx.tenant.updateMany({
          where: { id: tenantEvent.recordId, name: where.tenant },
          data: { name: data.tenant },
        });
        if (result.count)
          await logActivity(tx, {
            ...tenantEvent,
            before: { profile: false },
            after: { profile: true },
          });
        return result.count;
      });
    },
  };
}
