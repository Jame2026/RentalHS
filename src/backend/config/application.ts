import { timeZone } from "@/shared/utils/date";
import { env } from "./env";
export const application = {
  demo: env.demo,
  propertyId: "default",
  ownerId: "default-owner",
  floorId: "default-floor",
  timeZone,
} as const;
