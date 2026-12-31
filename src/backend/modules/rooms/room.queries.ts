import type { Prisma } from "@prisma/client";
import type {
  RoomDetail,
  RoomFormOptions,
  RoomRow,
} from "../../../shared/types/property.types.ts";
import { localDate } from "../../../shared/utils/date.ts";
import { movesInOn, roomStatus } from "../../../shared/utils/room.ts";
import { roomKinds } from "../../../shared/schemas/room.schema.ts";
import { dayOf, loadRates, asDate } from "../billing/billing.repository.ts";
import type { Db } from "../contracts/contract.common.ts";
import { minorOf } from "../tenant-ledger/tenant-ledger.repository.ts";

// A room with its open contracts, for every page that shows a status. Lists
// load it once for all rooms.
export const roomSelect = {
  id: true,
  unit: true,
  rent: true,
  currency: true,
  maintenance: true,
  floor: { select: { number: true } },
  roomType: { select: { name: true } },
  contracts: {
    where: { status: { in: ["active", "scheduled"] } },
    select: {
      id: true,
      status: true,
      startDate: true,
      rent: true,
      currency: true,
      tenants: {
        orderBy: [{ isPrimary: "desc" }, { tenantId: "asc" }],
        take: 1,
        select: { tenant: { select: { name: true, nameKm: true } } },
      },
    },
  },
} satisfies Prisma.RoomSelect;
export type RoomRecord = Prisma.RoomGetPayload<{ select: typeof roomSelect }>;

export function toRoomRow(
  room: RoomRecord,
  seesContracts: boolean,
  today = localDate(),
): RoomRow {
  const active = room.contracts.find((item) => item.status === "active");
  const contractStart = active ? dayOf(active.startDate) : null;
  const status = roomStatus(
    { contractStart, maintenance: room.maintenance },
    today,
  );
  const current = status === "occupied" ? active : undefined;
  const rentMinor = minorOf(room.rent, room.currency).toString();
  const agreed = current && minorOf(current.rent, current.currency).toString();
  return {
    id: room.id,
    unit: room.unit,
    floor: room.floor.number,
    type: room.roomType?.name ?? null,
    rentMinor,
    currency: room.currency,
    contractRent:
      seesContracts &&
      current &&
      agreed &&
      (agreed !== rentMinor || current.currency !== room.currency)
        ? { minor: agreed, currency: current.currency }
        : null,
    tenant: current?.tenants[0]?.tenant.name ?? "",
    tenantKm: current?.tenants[0]?.tenant.nameKm ?? "",
    status,
    movesIn: movesInOn(contractStart, today),
  };
}

export type RoomScope = {
  readable: readonly string[];
  // Where the user may add, edit and delete rooms and switch maintenance.
  managed: readonly string[];
  // Where the user may open contracts.
  contracts: readonly string[];
};

export async function roomDetail(
  db: Db,
  scope: RoomScope,
  id: string,
  today = localDate(),
): Promise<Omit<RoomDetail, "sample"> | null> {
  const room = await db.room.findFirst({
    where: { id, floor: { propertyId: { in: [...scope.readable] } } },
    select: {
      ...roomSelect,
      areaSqm: true,
      bedCount: true,
      bathroomCount: true,
      hasKitchen: true,
      hasBalcony: true,
      furnishingStatus: true,
      defaultDeposit: true,
      coverImageUrl: true,
      galleryImages: true,
      isListed: true,
      listingTitle: true,
      listingDescription: true,
      electricityRateOverride: true,
      waterRateOverride: true,
      trashFeeOverride: true,
      wifiFeeOverride: true,
      capacity: true,
      notes: true,
      roomTypeId: true,
      updatedAt: true,
      archivedAt: true,
      floor: {
        select: {
          number: true,
          property: { select: { id: true, name: true, archivedAt: true } },
        },
      },
      meters: {
        where: { removedOn: null },
        orderBy: { utility: "desc" },
        select: {
          utility: true,
          serial: true,
          readings: {
            orderBy: { readingDate: "desc" },
            take: 1,
            select: { readingDate: true, value: true },
          },
        },
      },
    },
  });
  if (!room) return null;
  const { property } = room.floor;
  const seesContracts = scope.contracts.includes(property.id);
  const canEdit =
    scope.managed.includes(property.id) &&
    !property.archivedAt &&
    !room.archivedAt;
  const row = toRoomRow(room, seesContracts, today);
  const contract = room.contracts.find((item) => item.status === "active");
  return {
    ...row,
    propertyId: property.id,
    property: property.name,
    propertyArchived: !!property.archivedAt,
    capacity: room.capacity,
    notes: room.notes ?? "",
    isListed: room.isListed,
    listingTitle: room.listingTitle,
    listingDescription: room.listingDescription,
    profile: {
      areaSqm: room.areaSqm?.toString() ?? null,
      bedCount: room.bedCount,
      bathroomCount: room.bathroomCount,
      hasKitchen: room.hasKitchen,
      hasBalcony: room.hasBalcony,
      furnishingStatus: room.furnishingStatus,
      defaultDeposit: room.defaultDeposit?.toString() ?? null,
      coverImageUrl: room.coverImageUrl,
      galleryImages: room.galleryImages,
      electricityRateOverride: room.electricityRateOverride?.toString() ?? null,
      waterRateOverride: room.waterRateOverride?.toString() ?? null,
      trashFeeOverride: room.trashFeeOverride?.toString() ?? null,
      wifiFeeOverride: room.wifiFeeOverride?.toString() ?? null,
    },
    meters: room.meters.map(({ utility, serial, readings: [last] }) => ({
      utility,
      serial,
      value: last?.value.toString() ?? "0",
      date: last ? dayOf(last.readingDate) : undefined,
    })),
    contractId: (seesContracts && contract?.id) || null,
    maintenance: room.maintenance,
    canSetMaintenance: canEdit && !room.contracts.length,
    canEdit,
    hasContract: room.contracts.length > 0,
    roomTypeId: room.roomTypeId,
    version: room.updatedAt.toISOString(),
  };
}

// The properties, floors and room types a new room can use.
export async function roomFormOptions(
  db: Db,
  propertyIds: readonly string[],
): Promise<RoomFormOptions> {
  const [properties, types, rates] = await Promise.all([
    db.property.findMany({
      where: { id: { in: [...propertyIds] }, archivedAt: null },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: {
        id: true,
        name: true,
        currency: true,
        depositMonths: true,
        trashFee: true,
        wifiFee: true,
        floors: { orderBy: { number: "asc" }, select: { number: true } },
      },
    }),
    db.roomType.findMany({
      where: { name: { in: [...roomKinds] } },
      orderBy: [{ name: "asc" }],
      select: { id: true, name: true },
    }),
    loadRates(db, [...propertyIds], asDate(localDate())),
  ]);
  return {
    properties: properties.map(
      ({ floors, depositMonths, trashFee, wifiFee, ...property }) => ({
        ...property,
        floors: [...new Set([...floors.map((f) => f.number), 0])],
        depositMonths: depositMonths?.toString() ?? null,
        trashFeeOverride: trashFee.toString(),
        wifiFeeOverride: wifiFee.toString(),
        electricityRateOverride:
          rates.get(property.id + ":electricity")?.unitPrice ?? "0",
        waterRateOverride: rates.get(property.id + ":water")?.unitPrice ?? "0",
      }),
    ),
    types: roomKinds.flatMap((name) =>
      types.filter((type) => type.name === name),
    ),
  };
}
