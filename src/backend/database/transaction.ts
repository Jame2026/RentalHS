import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
export function transaction<T>(
  work: (tx: Prisma.TransactionClient) => Promise<T>,
) {
  return prisma.$transaction(work);
}
