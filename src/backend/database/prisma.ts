import { PrismaClient } from "@prisma/client";
import { databaseConfig } from "../config/database.ts";
import { env } from "../config/env.ts";
import { currentUserId } from "../server/request-context.ts";
import { restrictedClient } from "./restricted.ts";
const cache = globalThis as typeof globalThis & {
  prisma?: PrismaClient;
  appPrisma?: PrismaClient;
};
// Owns the tables, so row-level security does not apply. Only for work with no
// signed-in user: public pages, sign-in and recovery, and background jobs.
export const ownerPrisma = (cache.prisma ??= new PrismaClient(databaseConfig));
// For signed-in requests. With DATABASE_APP_URL it reads only the user's rows.
export const prisma = env.databaseAppUrl
  ? restrictedClient(
      (cache.appPrisma ??= new PrismaClient({
        datasourceUrl: env.databaseAppUrl,
      })),
      currentUserId,
    )
  : ownerPrisma;
