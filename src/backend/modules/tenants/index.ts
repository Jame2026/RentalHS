export {
  patchTenant,
  listTenants,
  getTenant,
  createTenant,
  removeTenant,
} from "./tenant.controller";
export {
  getRegistrationProperties,
  getRegistrationRooms,
  getTenantPhoto,
  getUnassignedTenant,
  getUnassignedTenants,
  postRegistration,
} from "./registration.controller";
export { getTenantProfile, patchTenantProfile } from "./profile.controller";
export type { TenantChange } from "./tenant.types";
