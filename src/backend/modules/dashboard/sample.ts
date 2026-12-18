import type { Rental } from "@/shared/schemas/room.schema";

export const sample: Rental[] = [
  { id: "1", unit: "A-101", tenant: "Sok Dara", rent: 320 },
  { id: "2", unit: "A-102", tenant: "Chan Sreyneang", rent: 280 },
  { id: "3", unit: "A-103", tenant: "", rent: 300 },
  { id: "4", unit: "B-201", tenant: "Kim Vanna", rent: 420 },
  { id: "5", unit: "B-202", tenant: "Sam Lee", rent: 350 },
  { id: "6", unit: "B-203", tenant: "Chea Pisey", rent: 380 },
];
