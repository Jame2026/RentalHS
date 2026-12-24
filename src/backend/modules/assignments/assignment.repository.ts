import { Prisma, type PrismaClient } from "@prisma/client";
import type { AssignmentHistoryQuery } from "../../../shared/schemas/room-assignment.schema.ts";
import type {
  AssignmentEvent,
  AssignmentProperty,
  AssignmentRoom,
  LastReading,
} from "../../../shared/types/room-assignment.types.ts";
import { daysRemaining } from "../../../shared/utils/contract.ts";
import { byFloorAndUnit } from "../../../shared/utils/room.ts";
import { listedRooms } from "../../database/rentals.ts";
import { asDate, dayOf, loadRates } from "../billing/billing.repository.ts";
import { depositTotals } from "../deposits/deposit.calculator.ts";
import { minorOf } from "../tenant-ledger/tenant-ledger.repository.ts";

export async function assignmentProperties(
  db: PrismaClient,
  propertyIds: readonly string[],
): Promise<AssignmentProperty[]> {
  const rows = await db.property.findMany({
    where: { id: { in: [...propertyIds] }, archivedAt: null },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      nameKm: true,
      district: true,
      province: true,
    },
  });
  return rows.map(({ district, province, ...row }) => ({
    ...row,
    place: district || province || null,
  }));
}

export async function waterIsMetered(
  db: PrismaClient,
  propertyId: string,
  today: string,
) {
  const rates = await loadRates(db, [propertyId], asDate(today));
  return (rates.get(propertyId + ":water")?.basis ?? "metered") === "metered";
}

export async function assignmentRooms(
  db: PrismaClient,
  propertyId: string,
  today: string,
  money: boolean,
): Promise<AssignmentRoom[]> {
  const [waterMetered, rooms] = await Promise.all([
    waterIsMetered(db, propertyId, today),
    db.room.findMany({
      where: listedRooms([propertyId]),
      select: {
        id: true,
        unit: true,
        rent: true,
        currency: true,
        capacity: true,
        maintenance: true,
        defaultDeposit: true,
        roomType: { select: { name: true } },
        floor: {
          select: {
            number: true,
            name: true,
            property: { select: { depositMonths: true } },
          },
        },
        meters: {
          where: { removedOn: null },
          orderBy: [{ createdAt: "desc" }, { id: "asc" }],
          select: {
            utility: true,
            readings: {
              orderBy: { readingDate: "desc" },
              take: 1,
              select: { value: true, readingDate: true },
            },
          },
        },
        contracts: {
          where: { status: "active" },
          select: {
            id: true,
            rent: true,
            startDate: true,
            endDate: true,
            assignment: { select: { id: true, people: true } },
            tenants: {
              orderBy: [{ isPrimary: "desc" }, { tenantId: "asc" }],
              take: 1,
              select: { tenant: { select: { name: true, nameKm: true } } },
            },
            occupants: { where: { movedOutOn: null }, select: { id: true } },
            deposits: { select: { amount: true, transactions: true } },
          },
        },
      },
    }),
  ]);
  return rooms
    .map((room): AssignmentRoom => {
      const { currency, floor } = room;
      const [contract] = room.contracts;
      const last = (utility: "electricity" | "water"): LastReading => {
        const reading = room.meters.find((row) => row.utility === utility)
          ?.readings[0];
        return reading
          ? {
              value: reading.value.toString(),
              date: dayOf(reading.readingDate),
            }
          : null;
      };
      const tenant = contract?.tenants[0]?.tenant;
      const endDate = contract?.endDate ? dayOf(contract.endDate) : null;
      const rent = contract && money ? contract.rent : room.rent;
      const deposit =
        room.defaultDeposit ?? room.rent.mul(floor.property.depositMonths ?? 1);
      return {
        id: room.id,
        unit: room.unit,
        floor: floor.number,
        floorName: floor.name,
        type: room.roomType?.name ?? null,
        rentMinor: minorOf(rent, currency).toString(),
        currency,
        capacity: room.capacity,
        // Maintenance never hides a tenant.
        status: contract
          ? "occupied"
          : room.maintenance
            ? "maintenance"
            : "available",
        electricity: last("electricity"),
        water: last("water"),
        waterMetered,
        depositMinor: minorOf(deposit, currency).toString(),
        stay: contract
          ? {
              id: contract.assignment?.id ?? "",
              contractId: contract.id,
              tenant: tenant?.name ?? "",
              tenantKm: tenant?.nameKm ?? "",
              people: Math.max(
                contract.assignment?.people ?? 1,
                contract.occupants.length,
              ),
              startDate: dayOf(contract.startDate),
              endDate,
              daysLeft: daysRemaining(endDate, today),
              depositMinor: money
                ? contract.deposits
                    .reduce(
                      (sum, row) =>
                        sum +
                        depositTotals(
                          minorOf(row.amount, currency),
                          row.transactions,
                        ).remaining,
                      0n,
                    )
                    .toString()
                : null,
            }
          : null,
      };
    })
    .sort(byFloorAndUnit);
}

export const historyPageSize = 25;

export async function assignmentHistory(
  db: PrismaClient,
  propertyId: string,
  query: Omit<AssignmentHistoryQuery, "propertyId">,
  limit = historyPageSize,
): Promise<{ rows: AssignmentEvent[]; total: number }> {
  const { action, q, from, to, page } = query;
  const text = q && "%" + q.replace(/[\\%_]/g, "\\$&") + "%";
  const filters = [
    Prisma.sql`property_id = ${propertyId}`,
    ...(action ? [Prisma.sql`action = ${action}`] : []),
    ...(from ? [Prisma.sql`day >= ${from}::date`] : []),
    ...(to ? [Prisma.sql`day <= ${to}::date`] : []),
    ...(text
      ? [
          Prisma.sql`(tenant ILIKE ${text} OR tenant_km ILIKE ${text} OR room ILIKE ${text} OR from_room ILIKE ${text})`,
        ]
      : []),
  ];
  const events = Prisma.sql`
 WITH events AS (
  SELECT a.id || ':in' AS id, a.start_date AS day, a.created_at AS at, a.tenant_id, a.room_id, p.room_id AS from_room_id,
   CASE WHEN p.id IS NULL THEN 'move_in' ELSE 'transfer' END AS action
  FROM room_assignments a LEFT JOIN room_assignments p ON p.id = a.previous_assignment_id
  WHERE p.id IS NULL OR p.status = 'transferred'
  UNION ALL
  SELECT a.id || ':out', a.end_date, a.updated_at, a.tenant_id, a.room_id, NULL, 'move_out'
  FROM room_assignments a
  WHERE a.status = 'ended' AND NOT EXISTS (SELECT 1 FROM room_assignments n WHERE n.previous_assignment_id = a.id)
 ), named AS (
  SELECT e.id, e.day, e.at, e.action, t.name AS tenant, COALESCE(t.name_km, '') AS tenant_km,
   r.unit AS room, o.unit AS from_room, f.property_id
  FROM events e JOIN tenants t ON t.id = e.tenant_id JOIN rooms r ON r.id = e.room_id
  JOIN floors f ON f.id = r.floor_id LEFT JOIN rooms o ON o.id = e.from_room_id
 )`;
  const where = Prisma.sql`WHERE ${Prisma.join(filters, " AND ")}`;
  const [rows, [{ total }]] = await Promise.all([
    db.$queryRaw<
      {
        id: string;
        day: Date;
        action: AssignmentEvent["action"];
        tenant: string;
        tenant_km: string;
        room: string;
        from_room: string | null;
      }[]
    >`${events} SELECT * FROM named ${where}
 ORDER BY day DESC, at DESC, id LIMIT ${limit} OFFSET ${(page - 1) * limit}`,
    db.$queryRaw<
      { total: bigint }[]
    >`${events} SELECT count(*) AS total FROM named ${where}`,
  ]);
  return {
    rows: rows.map((row) => ({
      id: row.id,
      date: dayOf(row.day),
      action: row.action,
      tenant: row.tenant,
      tenantKm: row.tenant_km,
      room: row.room,
      fromRoom: row.from_room,
    })),
    total: Number(total),
  };
}
