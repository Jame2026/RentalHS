import { databaseUrl } from "./database-url";
export const env = {
  demo:
    process.env.DEMO_MODE === "true" ||
    (!process.env.DEMO_MODE && process.env.NODE_ENV === "development"),
  ownerGithubId: process.env.OWNER_GITHUB_ID?.trim(),
  databaseUrl: databaseUrl(process.env),
};
