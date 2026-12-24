// Adds an example property to the database in .env. The normal seed never does.
//   pnpm db:sample
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { PrismaClient } from "@prisma/client";
import { databaseUrl } from "../src/backend/config/database-url.ts";
import { addHgSample } from "./seeds/hg-residence.seed.ts";
import { createSample } from "./seeds/sample.seed.ts";

if (existsSync(".env")) loadEnvFile(".env");
const url = databaseUrl(process.env);
if (!url) throw new Error("Set the DB_* fields or DATABASE_URL in .env");
const db = new PrismaClient({ datasourceUrl: url });
try {
  const id = await db.$transaction(createSample, { timeout: 30000 });
  console.log(id ? "Sample property added." : "Sample property already there.");
  console.log(
    (await addHgSample(db))
      ? "HG Residence added."
      : "HG Residence already there.",
  );
} finally {
  await db.$disconnect();
}
