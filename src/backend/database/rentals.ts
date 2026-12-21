import type { Prisma, PrismaClient } from "@prisma/client";
import type { Rental } from "../../shared/schemas/room.schema.ts";
import type { TenantUpdate } from "../modules/tenants/tenant.types.ts";
import { timeZone } from "../../shared/utils/date.ts";

// New rooms go on the default floor. Every other call names the properties the
// caller may touch, and rooms outside them are treated as absent.
type Scope = { propertyId: string; floorId: string };
const select = {
  id: true,
  unit: true,
  rent: true,
  contracts: {
    where: { status: "active" },
    select: {
      id: true,
      startDate: true,
      tenants: {
        orderBy: [{ isPrimary: "desc" }, { tenantId: "asc" }],
        select: { tenant: { select: { id: true, name: true } } },
      },
    },
  },
} satisfies Prisma.RoomSelect;
type Unit = Prisma.RoomGetPayload<{ select: typeof select }>;

function asRental(room: Unit): Rental {
  const { id, unit, rent } = room;
  return {
    id,
    unit,
    rent,
    tenant: room.contracts[0]?.tenants[0]?.tenant.name ?? "",
  };
}

function today() {
  // Prisma represents PostgreSQL DATE as midnight UTC.
  const date = new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return new Date(date + "T00:00:00Z");
}

function newContract(name: string, rent: number) {
  return {
    status: "active" as const,
    startDate: today(),
    rent,
    tenants: { create: { isPrimary: true, tenant: { create: { name } } } },
  };
}

const inProperties = (propertyIds: readonly string[]) => ({
  propertyId: { in: [...propertyIds] },
});

export function createRentalStore(
  db: PrismaClient,
  { propertyId, floorId }: Scope,
) {
  return {
    async list(propertyIds: readonly string[]) {
      const rooms = await db.room.findMany({
        where: { floor: inProperties(propertyIds) },
        select,
        orderBy: [{ unit: "asc" }, { id: "asc" }],
      });
      return rooms.map(asRental);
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
    async create({ unit, rent, tenant }: Omit<Rental, "id">) {
      const room = await db.room.create({
        data: {
          unit,
          rent,
          floor: { connect: { id: floorId, propertyId } },
          contracts: tenant ? { create: newContract(tenant, rent) } : undefined,
        },
        select,
      });
      return asRental(room);
    },
    async changeTenant(
      { where, data }: TenantUpdate,
      propertyIds: readonly string[],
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
          await tx.contract.create({
            data: { roomId: room.id, ...newContract(data.tenant, room.rent) },
          });
          return 1;
        }
        // The current single-name UI cannot safely edit a joint lease.
        if (active.tenants.length !== 1) return 0;
        if (!data.tenant) {
          const endDate = today();
          if (endDate < active.startDate) return 0;
          await tx.contract.update({
            where: { id: active.id },
            data: { status: "terminated", endDate },
          });
          // Nobody is left to start a renewal that was waiting.
          await tx.contract.updateMany({
            where: { renewedFromId: active.id, status: "scheduled" },
            data: { status: "draft" },
          });
          return 1;
        }
        const result = await tx.tenant.updateMany({
          where: { id: active.tenants[0].tenant.id, name: where.tenant },
          data: { name: data.tenant },
        });
        return result.count;
      });
    },
  };
}
