import type { WithId } from "../types/common.types.ts";
import { tenantLabel } from "./tenant.schema.ts";
import { z } from "zod";

export const roomSchema = z.object({
  unit: z.string().trim().min(1).max(32),
  tenant: tenantLabel,
  rent: z.number().int().positive().max(1000000),
});

export type Rental = WithId<z.infer<typeof roomSchema>>;

export function summarize(rows: Rental[]) {
  const occupied = rows.filter((row) => row.tenant);
  return {
    occupied: occupied.length,
    vacant: rows.length - occupied.length,
    income: occupied.reduce((sum, row) => sum + row.rent, 0),
  };
}
