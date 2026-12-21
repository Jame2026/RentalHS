import { z } from "zod";
import { personFields } from "./tenant-registration.schema.ts";

// Edits the person in the create form, plus the ID number kept on the contract.
export const tenantProfileSchema = z.strictObject({
  ...personFields,
  // Empty keeps the saved number, which the browser never receives.
  idNumber: z.string().trim().max(40),
  removePhoto: z.boolean(),
  version: z.string().min(1).max(40),
});
export type TenantProfileInput = z.infer<typeof tenantProfileSchema>;
