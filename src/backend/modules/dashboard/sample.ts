import type { Rental } from "@/shared/schemas/room.schema";
import type { RoomStatus } from "@/shared/enums/room-status";

const room = (
  id: string,
  unit: string,
  dollars: number,
  tenant = "",
  status: RoomStatus = tenant ? "occupied" : "available",
): Rental => ({
  id,
  unit,
  property: "ផ្ទះជួល A",
  floor: Math.ceil(Number(id) / 3),
  type: ["Single Room", "Studio", "1 Bedroom Unit", "2 Bedroom Unit"][
    [1, 1, 0, 2, 2, 1, 3, 2, 1][Number(id) - 1]
  ],
  tenant,
  rentMinor: String(dollars * 100),
  currency: "USD",
  status,
  movesIn: null,
  canEdit: true,
});

export const sample: Rental[] = [
  // The only demo tenant with a sample ledger.
  { ...room("1", "A-101", 320, "Sok Dara"), ledgerTenantId: "sample-tenant" },
  room("2", "A-102", 280, "Chan Sreyneang"),
  room("3", "A-103", 300),
  room("4", "B-201", 420, "Kim Vanna"),
  room("5", "B-202", 350, "Sam Lee"),
  room("6", "B-203", 380, "Chea Pisey"),
  room("7", "C-301", 520, "Ros Sophea"),
  room("8", "C-302", 400),
  room("9", "C-303", 310, "", "maintenance"),
];
