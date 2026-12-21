import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { getAccountSession } from "../../auth/session";
import { application } from "../../config/application";
import { permittedProperties } from "../../auth/authorize";
import { requireAuth } from "../../guards/require-auth";
import { requireScope } from "../../guards/require-permission";
import { prisma } from "../../database/prisma";
import { startDueRenewals } from "../contracts/contract.rollover";
import { rentals } from "../rooms/room.repository";
import { sample } from "./sample";

// Rooms in every property where the user may read rooms.
export { getDashboardData } from "./dashboard.service";

export async function loadRentals() {
  if (application.demo) return sample;
  const scope = await requireScope("rooms:read");
  await startDueRenewals(prisma);
  return rentals.list(scope);
}

// Pages show an empty list, not an error, to a user without memberships yet.
export async function getOwnerRentals() {
  if (application.demo) return sample;
  if (!(await getAccountSession())) redirect(`/${await getLocale()}/login`);
  const actor = await requireAuth();
  await startDueRenewals(prisma);
  return rentals.list(permittedProperties(actor, "rooms:read"));
}
