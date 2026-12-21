import { timeZone } from "@/shared/utils/date";
import { env } from "./env";
export const application = {
  demo: env.demo,
  ownerId: "default-owner",
  timeZone,
} as const;
