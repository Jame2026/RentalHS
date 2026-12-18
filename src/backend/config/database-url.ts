export function databaseUrl(config: NodeJS.ProcessEnv) {
  if (config.DATABASE_URL) return config.DATABASE_URL;
  const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME } = config;
  if (!DB_HOST || !DB_USER || !DB_PASSWORD || !DB_NAME) return undefined;
  const url = new URL("postgresql://localhost");
  url.hostname = DB_HOST;
  url.port = DB_PORT || "5432";
  if (url.hostname !== DB_HOST || url.port !== (DB_PORT || "5432"))
    throw new Error("Invalid PostgreSQL host or port");
  url.username = encodeURIComponent(DB_USER);
  url.password = encodeURIComponent(DB_PASSWORD);
  url.pathname = "/" + encodeURIComponent(DB_NAME);
  return url.href;
}
