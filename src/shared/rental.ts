import { z } from "zod";

export const rentalSchema = z.object({
  unit: z.string().trim().min(1).max(32),
  tenant: z.string().trim().max(80),
  rent: z.number().int().positive().max(1000000),
});

export type Rental = z.infer<typeof rentalSchema> & { id: string };

export function summarize(rows: Rental[]) {
  const occupied = rows.filter(row => row.tenant);
  return {
    occupied: occupied.length,
    vacant: rows.length - occupied.length,
    income: occupied.reduce((sum, row) => sum + row.rent, 0),
  };
}
