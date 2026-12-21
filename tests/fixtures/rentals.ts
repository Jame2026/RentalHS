import type { Rental } from "../../src/shared/schemas/room.schema.ts";

const room = { currency: "USD", movesIn: null } as const;
export const rentals: Rental[] = [
  {
    ...room,
    id: "1",
    unit: "A",
    tenant: "Lee",
    rentMinor: "20000",
    status: "occupied",
  },
  {
    ...room,
    id: "2",
    unit: "B",
    tenant: "",
    rentMinor: "30000",
    status: "available",
  },
];
