import { env } from "./env";
export const application = {
  demo: env.demo,
  propertyId: "default",
  timeZone: "Asia/Phnom_Penh",
} as const;
