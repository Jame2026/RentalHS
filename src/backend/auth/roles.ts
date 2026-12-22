import type { PropertyRole } from "@/shared/constants/permissions";
export type { PropertyRole } from "@/shared/constants/permissions";

// Who is acting: their organization, and their property roles keyed by
// property ID, loaded from the user's memberships.
export type Principal = {
  userId: string;
  organizationId: string | null;
  memberships: ReadonlyMap<string, PropertyRole>;
};
