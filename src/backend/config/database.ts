import { env } from "./env.ts";
export const databaseConfig = env.databaseUrl
  ? { datasourceUrl: env.databaseUrl }
  : undefined;
