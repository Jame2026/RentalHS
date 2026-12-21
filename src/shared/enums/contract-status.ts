export const ContractStatus = {
  DRAFT: "draft",
  ACTIVE: "active",
  EXPIRED: "expired",
  TERMINATED: "terminated",
  SCHEDULED: "scheduled",
} as const;
export type ContractStatus =
  (typeof ContractStatus)[keyof typeof ContractStatus];
