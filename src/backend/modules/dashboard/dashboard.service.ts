import type { Rental } from "@/shared/schemas/room.schema";
import type { DashboardOverview } from "@/shared/types/dashboard.types";
import { monthStart } from "@/shared/utils/date";
import { permittedProperties } from "../../auth/authorize";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { requireAuth } from "../../guards/require-auth";
import { startDueRenewals } from "../contracts/contract.rollover";
import { rentals } from "../rooms/room.repository";
import { sample } from "./sample";
import { sampleFinance } from "./dashboard.sample";

export type DashboardData = { rentals: Rental[]; overview: DashboardOverview };

// Room figures come from the caller's permitted properties. Finance figures
// stay sample data until invoices and payments exist.
export async function getDashboardData(
  now = new Date(),
): Promise<DashboardData> {
  const base = {
    today: now.toISOString(),
    reservedRooms: 0,
    finance: sampleFinance(now),
    sample: true,
  };
  if (application.demo)
    return {
      rentals: sample,
      overview: {
        ...base,
        propertyCount: 1,
        newTenants: 1,
        capabilities: { canAssign: true, canBill: true },
      },
    };
  const actor = await requireAuth();
  const roomScope = permittedProperties(actor, "rooms:read");
  await startDueRenewals(prisma);
  const [rows, newTenants, propertyCount] = await Promise.all([
    rentals.list(roomScope),
    rentals.countNewContracts(roomScope, monthStart(now)),
    prisma.property.count({
      where: { id: { in: roomScope }, archivedAt: null },
    }),
  ]);
  return {
    rentals: rows,
    overview: {
      ...base,
      propertyCount,
      newTenants,
      capabilities: {
        canAssign: permittedProperties(actor, "tenants:update").length > 0,
        canBill: permittedProperties(actor, "invoices:generate").length > 0,
      },
    },
  };
}
