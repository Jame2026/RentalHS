export const activityKinds = [
  "created",
  "updated",
  "voided",
  "archived",
  "restored",
  "exported",
  "signed_in",
  "signed_out",
  "sign_in_failed",
] as const;
export type ActivityKind = (typeof activityKinds)[number];
export type ActivityRow = {
  id: string;
  createdAt: string;
  userId: string | null;
  userName: string | null;
  userRole: string | null;
  action: string;
  kind: ActivityKind;
  section: string;
  isImportant: boolean;
  messageKey: string;
  messageValues: Record<string, unknown>;
  recordType: string | null;
  recordId: string | null;
  propertyId: string | null;
  organizationId: string | null;
  changes: Record<string, unknown> | null;
  reason: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  href: string | null;
};
export type ActivityPage = {
  rows: ActivityRow[];
  total: number;
  page: number;
  canExport: boolean;
  stats: { today: number; week: number; important: number; failed: number };
  users: { id: string; name: string }[];
  sections: string[];
};
