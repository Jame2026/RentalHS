import type { BadgeTone } from "@/frontend/components/ui/Badge";

// Translation key and badge tone for each status shown on the dashboard.
export const statusBadges: Record<string, { key: string; tone: BadgeTone }> = {
  paid: { key: "statusPaid", tone: "success" },
  partial: { key: "statusPartial", tone: "warning" },
  unpaid: { key: "statusUnpaid", tone: "neutral" },
  overdue: { key: "statusOverdue", tone: "error" },
  active: { key: "statusActive", tone: "success" },
  expiring: { key: "statusExpiring", tone: "warning" },
  open: { key: "statusOpen", tone: "info" },
  inProgress: { key: "statusInProgress", tone: "warning" },
  done: { key: "statusDone", tone: "success" },
  high: { key: "priorityHigh", tone: "error" },
  medium: { key: "priorityMedium", tone: "warning" },
  low: { key: "priorityLow", tone: "neutral" },
};

export const methodKeys = {
  cash: "methodCash",
  bank: "methodBank",
  khqr: "methodKhqr",
  aba: "methodAba",
  acleda: "methodAcleda",
  wing: "methodWing",
  other: "methodOther",
  security_deposit: "methodSecurityDeposit",
} as const;
