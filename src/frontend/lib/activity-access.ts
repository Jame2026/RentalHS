import "server-only";
import { headers } from "next/headers";
import { pathHeader } from "@/shared/constants/headers";

// The proxy supplies only the pathname. Data access is enforced by the API.
export async function isActivityLogsRequest() {
  const path = (await headers()).get(pathHeader) ?? "";
  return /^\/(?:en|km)\/activity-logs\/?$/.test(path);
}
