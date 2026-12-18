import type { Rental } from "../../src/shared/schemas/room.schema.ts";
export const rentals: Rental[] = [
  { id: "1", unit: "A", tenant: "Lee", rent: 200 },
  { id: "2", unit: "B", tenant: "", rent: 300 },
];
