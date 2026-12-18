import { z } from "zod";
import type { Pagination } from "../types/pagination.types.ts";

export const idSchema = z.string().trim().min(1);
export const dateSchema = z.iso.date();
export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  size: z.coerce.number().int().min(1).max(100).default(25),
}) satisfies z.ZodType<Pagination>;
