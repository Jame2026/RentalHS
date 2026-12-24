import type { RoomAssignmentsView } from "@/shared/types/room-assignment.types";
import { addDays, daysRemaining } from "@/shared/utils/contract";
import { localDate } from "@/shared/utils/date";

type Sample = [
  unit: string,
  type: string,
  rent: number,
  capacity: number,
  stay?: [name: string, nameKm: string, people: number, daysLeft: number],
];
const rooms: Sample[] = [
  ["101", "Studio", 120, 2, ["Kim Sophea", "គឹម សុភា", 1, 219]],
  ["102", "Studio", 120, 2, ["Chea Vannak", "ជា វណ្ណៈ", 2, 158]],
  ["103", "Single room", 80, 1, ["Sok Dara", "សុខ ដារ៉ា", 1, 38]],
  ["104", "Single room", 80, 1],
  ["201", "1 bedroom", 150, 3, ["Ly Bopha", "លី បុប្ផា", 2, 80]],
  ["203", "Studio", 130, 2],
  ["302", "1 bedroom", 160, 3],
];

export function sampleAssignments(today = localDate()): RoomAssignmentsView {
  const property = {
    id: "demo",
    name: "HG Residence",
    nameKm: "អគារ HG",
    place: "Toul Kork",
  };
  return {
    viewerId: "demo",
    properties: [property],
    property,
    today,
    rooms: rooms.map(([unit, type, rent, capacity, stay]) => {
      const endDate = stay ? addDays(today, stay[3]) : null;
      return {
        id: "demo-" + unit,
        unit,
        floor: Number(unit[0]),
        floorName: null,
        type,
        rentMinor: String(rent * 100),
        currency: "USD",
        capacity,
        status: stay
          ? "occupied"
          : unit === "302"
            ? "maintenance"
            : "available",
        electricity: { value: "1328", date: addDays(today, -4) },
        water: { value: "309", date: addDays(today, -4) },
        waterMetered: true,
        depositMinor: String(rent * 100),
        stay: stay
          ? {
              id: "demo-" + unit,
              contractId: "demo-" + unit,
              tenant: stay[0],
              tenantKm: stay[1],
              people: stay[2],
              startDate: addDays(endDate!, -364),
              endDate,
              daysLeft: daysRemaining(endDate, today),
              depositMinor: String(rent * 100),
            }
          : null,
      };
    }),
    history: [
      {
        id: "demo-1",
        date: addDays(today, -145),
        action: "transfer",
        tenant: "Kim Sophea",
        tenantKm: "គឹម សុភា",
        room: "101",
        fromRoom: "104",
      },
    ],
    waiting: [],
    can: { manage: false, contracts: false },
    sample: true,
  };
}
