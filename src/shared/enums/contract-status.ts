export const ContractStatus = {
  DRAFT: "draft",
  ACTIVE: "active",
  EXPIRED: "expired",
  TERMINATED: "terminated",
  TRANSFERRED: "transferred",
  SCHEDULED: "scheduled",
} as const;
export type ContractStatus =
  (typeof ContractStatus)[keyof typeof ContractStatus];
