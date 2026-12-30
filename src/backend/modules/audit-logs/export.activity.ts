import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { requireAuth } from "../../guards/require-auth";
import { logActivity } from "./activity.service";

// Call only after rendering, before releasing the file. Rendering must never hold a transaction.
export async function logExport(
  action: "report.export" | "property.export" | "contract.export" | "invoice.export" | "ledger.export" | "billing.export",
  recordId: string,
  propertyIds: readonly string[],
) {
  if (application.demo) return;
  const actor = await requireAuth();
  const scope = new Set(propertyIds);
  await prisma.$transaction((tx) => logActivity(tx, {
    actorId: actor.userId,
    action,
    organizationId: actor.organizationId,
    propertyId: scope.size === 1 ? propertyIds[0] : null,
    recordId,
  }));
}
