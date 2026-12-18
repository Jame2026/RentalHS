// Auth.js admits only the configured owner.
export type Role = "owner";
export type Principal = { role: Role; propertyId: string };
