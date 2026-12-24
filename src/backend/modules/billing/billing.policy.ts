import type { Permission } from "@/shared/constants/permissions";
import type { BillingCapabilities } from "@/shared/types/billing.types";
import { permittedProperties } from "../../auth/authorize";
import { AppError } from "../../errors/app-error";
import { requireAuth } from "../../guards/require-auth";

export type BillingActor = { userId: string; propertyIds: string[] };

export async function requireBillingScope(
  permission: Permission,
  propertyId?: string,
): Promise<BillingActor> {
  const actor = await requireAuth();
  const scope = permittedProperties(actor, permission);
  if (!scope.length) throw new AppError("FORBIDDEN");
  if (propertyId && !scope.includes(propertyId))
    throw new AppError("NOT_FOUND");
  return {
    userId: actor.userId,
    propertyIds: propertyId ? [propertyId] : scope,
  };
}

export async function billingCapabilities(): Promise<BillingCapabilities> {
  const actor = await requireAuth();
  const has = (permission: Permission) =>
    permittedProperties(actor, permission).length > 0;
  return {
    generate: has("invoices:generate"),
    applyPenalties: has("penalties:apply"),
    configure: has("billing:configure"),
  };
}
