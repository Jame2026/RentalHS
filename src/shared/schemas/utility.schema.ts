import { z } from "zod";
import { dateSchema, idSchema } from "../utils/validation.ts";
export const utilitySchema = z
  .strictObject({
    roomId: idSchema,
    utility: z.enum(["water", "electricity"]),
    readingDate: dateSchema,
    previousReading: z.number().nonnegative(),
    currentReading: z.number().nonnegative(),
  })
  .refine((value) => value.currentReading >= value.previousReading, {
    path: ["currentReading"],
    message: "Reading decreased",
  });
export type UtilityInput = z.infer<typeof utilitySchema>;
