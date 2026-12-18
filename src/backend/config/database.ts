import { env } from "./env";
export const databaseConfig = env.databaseUrl
  ? { datasourceUrl: env.databaseUrl }
  : undefined;
