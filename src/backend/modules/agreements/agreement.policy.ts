import { AppError } from "../../errors/app-error.ts";
import { canOpenUsers, type AdminActor } from "../users/user.policy.ts";

// Only administrators (super_admin or organization owner) can edit or publish
// agreement templates.
export const canManageAgreementTemplates = (actor: AdminActor) =>
  canOpenUsers(actor) && actor.organizationId !== null;

export function assertCanManageAgreementTemplates(actor: AdminActor) {
  if (!canManageAgreementTemplates(actor)) throw new AppError("FORBIDDEN");
}
