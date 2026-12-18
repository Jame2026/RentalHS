import { z } from "zod";
export const propertySchema = z.strictObject({
  name: z.string().trim().min(1),
  address: z.string().trim().min(1).optional(),
});
export type PropertyInput = z.infer<typeof propertySchema>;
