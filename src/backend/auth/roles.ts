import type { PropertyRole } from "@/shared/constants/permissions";
export type { PropertyRole } from "@/shared/constants/permissions";

// Property roles keyed by property ID, loaded from the user's memberships.
export type Principal = {
  userId: string;
  memberships: ReadonlyMap<string, PropertyRole>;
};
