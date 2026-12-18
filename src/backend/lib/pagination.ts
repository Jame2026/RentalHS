import { z } from "zod";
const paging = z.object({
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  size: z.coerce.number().int().min(1).max(100).default(25),
});
export function pagination(input: unknown) {
  const { page, size } = paging.parse(input);
  return { skip: (page - 1) * size, take: size };
}
