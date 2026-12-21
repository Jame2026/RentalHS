import { RoomStatus } from "../enums/room-status.ts";
import type { Rental } from "../schemas/room.schema.ts";
import type { Currency } from "../types/currency.types.ts";
import type { RoomSummary } from "../types/property.types.ts";
import { localDate } from "./date.ts";

// The one rule for a room's status. A contract counts from its start date until
// it is closed, even when its end date has passed: the tenant may still live
// there. Maintenance never hides a tenant.
export function roomStatus(
  room: { contractStart: string | null; maintenance: boolean },
  today = localDate(),
): RoomStatus {
  if (room.contractStart && room.contractStart <= today)
    return RoomStatus.OCCUPIED;
  if (room.contractStart) return RoomStatus.RESERVED;
  return room.maintenance ? RoomStatus.MAINTENANCE : RoomStatus.AVAILABLE;
}

// The day a tenant who has signed but not moved in yet will arrive.
export const movesInOn = (contractStart: string | null, today = localDate()) =>
  contractStart && contractStart > today ? contractStart : null;

// Whether a new tenant can be given the room.
export const canAssign = (room: Pick<Rental, "status" | "tenant">) =>
  room.status === RoomStatus.AVAILABLE && !room.tenant;

// A cached room after its tenant changed, with the status that follows.
export function withTenant<T extends Rental>(
  room: T,
  tenant: string,
  startDate = localDate(),
): T {
  const contractStart = tenant ? startDate : null;
  return {
    ...room,
    tenant,
    status: roomStatus({ contractStart, maintenance: false }),
    movesIn: movesInOn(contractStart),
  };
}

// Every room has exactly one status, so the four add up to the total.
export function countRooms(rooms: { status: RoomStatus }[]): RoomSummary {
  const count = (status: RoomStatus) =>
    rooms.filter((room) => room.status === status).length;
  const occupied = count(RoomStatus.OCCUPIED);
  return {
    rooms: rooms.length,
    occupied,
    reserved: count(RoomStatus.RESERVED),
    available: count(RoomStatus.AVAILABLE),
    maintenance: count(RoomStatus.MAINTENANCE),
    occupancy: rooms.length ? Math.round((100 * occupied) / rooms.length) : 0,
  };
}

// The counts, and the listed rent of every room, occupied or not. Each currency
// has its own total.
export function summarizeRooms(
  rooms: { status: RoomStatus; rentMinor: string; currency: Currency }[],
) {
  const totals = new Map<Currency, bigint>();
  for (const { currency, rentMinor } of rooms)
    totals.set(currency, (totals.get(currency) ?? 0n) + BigInt(rentMinor));
  return {
    ...countRooms(rooms),
    // USD first, as everywhere else.
    rentRoll: [...totals]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([currency, total]) => ({
        currency,
        totalMinor: total.toString(),
      })),
  };
}

const collator = new Intl.Collator("en", { numeric: true });
// Floor first, then 2 before 10.
export const byFloorAndUnit = (
  a: { floor: number; unit: string },
  b: { floor: number; unit: string },
) => a.floor - b.floor || collator.compare(a.unit, b.unit);
