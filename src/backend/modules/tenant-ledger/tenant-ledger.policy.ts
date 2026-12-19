import type { Permission } from "@/shared/constants/permissions";
import type { LedgerCapabilities } from "@/shared/types/tenant-ledger.types";
import { permittedProperties } from "../../auth/authorize";
import { requireAuth } from "../../guards/require-auth";
import { requireBillingScope } from "../billing/billing.policy";

// Ledger figures need invoices:read, so staff see none. No permission
// anywhere is 403; a property or tenant outside the scope is 404.
export const requireLedgerScope = (
  permission: Permission = "invoices:read",
  propertyId?: string,
) => requireBillingScope(permission, propertyId);

export async function ledgerCapabilities(): Promise<LedgerCapabilities> {
  const actor = await requireAuth();
  const record = permittedProperties(actor, "payments:record").length > 0;
  return { recordPayment: record, notes: record };
}
