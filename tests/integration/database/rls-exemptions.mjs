// Tables without row rules, and why. A restricted login can read every row of
// these, so a new table needs either a rule or a reason here.
const signIn = "Read before a user is identified. Protected by app checks only";
const lookup = "Shared list with no owner";

export const rlsExemptions = {
  users: signIn,
  accounts: signIn,
  sessions: signIn,
  auth_throttles: signIn,
  verification_tokens: signIn,
  user_roles: signIn,
  roles: lookup,
  permissions: lookup,
  role_permissions: lookup,
  room_types: lookup,
  expense_categories: lookup,
  inventory_categories: lookup,
  notification_templates: lookup,
  organizations: "A new organization has no member yet",
  organization_members: "A new organization has no member yet",
  notifications: "Belongs to a user, not a property. Not yet scoped",
  settings: "Key and value with no owner column. Not yet scoped",
  audit_logs: "Written by sign-in flows. Not yet scoped",
  activity_logs: "Append only. Not yet scoped",
  files: "Not yet scoped",
  _prisma_migrations: "The app login gets no access",
};
