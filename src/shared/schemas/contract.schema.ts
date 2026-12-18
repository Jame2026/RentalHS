import { z } from "zod";
import { ContractStatus } from "../enums/contract-status.ts";
import { dateSchema, idSchema } from "../utils/validation.ts";

export const contractSchema = z
  .strictObject({
    roomId: idSchema,
    tenantId: idSchema,
    startDate: dateSchema,
    endDate: dateSchema.optional(),
    status: z.enum(ContractStatus),
  })
  .refine((value) => !value.endDate || value.endDate >= value.startDate, {
    path: ["endDate"],
    message: "End date precedes start date",
  });
export type ContractInput = z.infer<typeof contractSchema>;
