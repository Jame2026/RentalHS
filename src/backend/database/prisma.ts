import { PrismaClient } from "@prisma/client";
import { databaseConfig } from "../config/database.ts";
const cache = globalThis as typeof globalThis & { prisma?: PrismaClient };
export const prisma = (cache.prisma ??= new PrismaClient(databaseConfig));
