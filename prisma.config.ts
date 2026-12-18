import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { defineConfig } from "prisma/config";
import { databaseUrl } from "./src/backend/config/database-url.ts";

if (existsSync(".env")) loadEnvFile(".env");
const url = databaseUrl(process.env);
if (url) process.env.DATABASE_URL = url;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "node --experimental-strip-types prisma/seed.ts",
  },
});
