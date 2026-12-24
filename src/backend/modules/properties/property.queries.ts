import type { PropertyRoomsQuery } from "../../../shared/schemas/property.schema.ts";
import { roomsPerPage } from "../../../shared/schemas/property.schema.ts";
import type {
  PropertyDetail,
  PropertyExportRecord,
  PropertyRow,
  RoomRow,
} from "../../../shared/types/property.types.ts";
import { localDate } from "../../../shared/utils/date.ts";
import {
  byFloorAndUnit,
  countRooms,
  summarizeRooms,
} from "../../../shared/utils/room.ts";
import { fullAddress } from "../../../shared/utils/address.ts";
import { asDate, loadRates } from "../billing/billing.repository.ts";
import { toFiles } from "./property.files.ts";
import { toProfile } from "./property.profile.ts";
import type { Db } from "../contracts/contract.common.ts";
import { roomSelect, toRoomRow } from "../rooms/room.queries.ts";

const rooms = { where: { archivedAt: null }, select: roomSelect };

export async function listProperties(
  db: Db,
  propertyIds: readonly string[],
  archived = false,
  today = localDate(),
): Promise<PropertyRow[]> {
  const rows = await db.property.findMany({
    where: {
      id: { in: [...propertyIds] },
      deletedAt: null,
      archivedAt: archived ? { not: null } : null,
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: {
      id: true,
      code: true,
      name: true,
      nameKm: true,
      type: true,
      status: true,
      address: true,
      commune: true,
      district: true,
      province: true,
      postalCode: true,
      country: true,
      archivedAt: true,
      floors: { select: { rooms } },
    },
  });
  return rows.map(
    ({
      floors,
      archivedAt,
      id,
      code,
      name,
      nameKm,
      type,
      status,
      ...place
    }) => {
      const summary = countRooms(
        floors.flatMap((floor) =>
          floor.rooms.map((room) => toRoomRow(room, false, today)),
        ),
      );
      return {
        id,
        code,
        name,
        nameKm: nameKm ?? "",
        type,
        status,
        ...summary,
        address: fullAddress(place),
        archived: !!archivedAt,
      };
    },
  );
}

export async function listPropertyExportRecords(
  db: Db,
  readableIds: readonly string[],
  contractIds: readonly string[],
  archived = false,
  today = localDate(),
): Promise<PropertyExportRecord[]> {
  if (!readableIds.length) return [];
  const [properties, rates] = await Promise.all([
    db.property.findMany({
      where: {
        id: { in: [...readableIds] },
        deletedAt: null,
        archivedAt: archived ? { not: null } : null,
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      include: {
        floors: { orderBy: { number: "asc" }, select: { number: true } },
      },
    }),
    loadRates(db, [...readableIds], asDate(today)),
  ]);
  return properties.map((property) => {
    const seesMoney = contractIds.includes(property.id);
    return {
      id: property.id,
      canBill: seesMoney,
      values: toProfile(property, rates, seesMoney),
    };
  });
}

// Search, status filter and one page, in floor and room order.
export function pageRooms(rows: RoomRow[], query: PropertyRoomsQuery) {
  const text = query.q.toLowerCase();
  const found = rows
    .filter(
      (row) =>
        (!query.status || row.status === query.status) &&
        [row.unit, row.tenant, row.tenantKm ?? ""].some((value) =>
          value.toLowerCase().includes(text),
        ),
    )
    .sort(byFloorAndUnit);
  const pages = Math.max(1, Math.ceil(found.length / roomsPerPage));
  const page = Math.min(query.page, pages);
  return {
    rooms: found.slice((page - 1) * roomsPerPage, page * roomsPerPage),
    page,
    limit: roomsPerPage,
    total: found.length,
  };
}

export type PropertyScope = {
  readable: readonly string[];
  roomManaged: readonly string[];
  editable: readonly string[];
  managed: readonly string[];
  billing: readonly string[];
  contracts: readonly string[];
};

// One query reads the property with all its rooms, open contracts and tenants.
// Status and totals are worked out from it, never stored.
export async function propertyDetail(
  db: Db,
  scope: PropertyScope,
  id: string,
  query: PropertyRoomsQuery,
  today = localDate(),
): Promise<Omit<PropertyDetail, "sample"> | null> {
  if (!scope.readable.includes(id)) return null;
  const [property, rates] = await Promise.all([
    db.property.findUnique({
      where: { id, deletedAt: null },
      include: {
        createdBy: { select: { name: true } },
        files: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
        floors: {
          orderBy: { number: "asc" },
          select: { number: true, rooms, _count: { select: { rooms: true } } },
        },
      },
    }),
    loadRates(db, [id], asDate(today)),
  ]);
  if (!property) return null;
  const { floors } = property;
  const records = floors.flatMap((floor) => floor.rooms);
  const seesMoney = scope.contracts.includes(id);
  const rows = records.map((room) => toRoomRow(room, seesMoney, today));
  const { rentRoll, ...summary } = summarizeRooms(rows);
  const archived = !!property.archivedAt;
  return {
    id,
    code: property.code,
    name: property.name,
    profile: toProfile(property, rates, seesMoney),
    files: toFiles(property.files, scope.editable.includes(id), today),
    floors: floors.at(-1)?.number ?? 0,
    highestFloorUsed:
      floors.filter((floor) => floor._count.rooms).at(-1)?.number ?? 0,
    address: fullAddress(property),
    addedBy: property.createdBy?.name ?? null,
    addedOn: localDate(property.createdAt),
    archived,
    version: property.updatedAt.toISOString(),
    summary,
    rentRoll: seesMoney ? rentRoll : null,
    ...pageRooms(rows, query),
    blockers: records
      .filter((room) => room.contracts.length)
      .map((room) => ({
        roomId: room.id,
        unit: room.unit,
        floor: room.floor.number,
      }))
      .sort(byFloorAndUnit)
      .map(({ roomId, unit }) => ({ roomId, unit })),
    can: {
      addRoom: !archived && scope.roomManaged.includes(id),
      edit: !archived && scope.editable.includes(id),
      billing: !archived && scope.billing.includes(id),
      archive: scope.managed.includes(id),
    },
  };
}
