import "server-only";
import { headers } from "next/headers";
import { forbidden } from "next/navigation";
import { pathHeader } from "@/shared/constants/headers";
import { ApiReadError, readApi } from "./server-api";

const reportPage = /^\/(?:en|km)\/reports\/([\w-]+)\/?$/;

// Pages are sent in parts, and the first part fixes the status. The dashboard
// layout calls this before that, so a closed report answers 403. The report's
// data has its own check, so nothing depends on this header.
export async function refuseClosedReport() {
  const path = (await headers()).get(pathHeader) ?? "";
  const key = reportPage.exec(path)?.[1];
  if (!key) return;
  let denied = false;
  try {
    await readApi(`reports/${key}/access`);
  } catch (error) {
    // The page shows any other problem itself.
    if (!(error instanceof ApiReadError)) throw error;
    denied = error.code === "FORBIDDEN";
  }
  if (denied) forbidden();
}
