import { paginationSchema } from "@/shared/utils/validation";
export function pagination(input: unknown) {
  const { page, size } = paginationSchema.parse(input);
  return { skip: (page - 1) * size, take: size };
}
