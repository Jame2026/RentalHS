import { databaseUrl } from "./database-url.ts";
// A provider works only with both halves of its credentials.
export const configuredProviders = () => ({
  google: !!(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET),
  apple: !!(process.env.AUTH_APPLE_ID && process.env.AUTH_APPLE_SECRET),
  github: !!(process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET),
});
export const env = {
  demo:
    process.env.DEMO_MODE === "true" ||
    (!process.env.DEMO_MODE && process.env.NODE_ENV === "development"),
  ownerGithubId: process.env.OWNER_GITHUB_ID?.trim(),
  databaseUrl: databaseUrl(process.env),
  // A login that does not own the tables (prisma/sql/app-role.sql). Optional.
  databaseAppUrl: process.env.DATABASE_APP_URL?.trim() || undefined,
};
