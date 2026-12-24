import type { Currency } from "@/shared/types/currency.types";

export const minorDigits: Record<Currency, number> = { USD: 2, KHR: 0 };

export const utilityUnits = { electricity: "kWh", water: "m3" } as const;

export const settingKeys = {
  policy: "billing.policy",
  penalty: "billing.penalty",
  automation: "billing.automation",
} as const;

export const auditActions = {
  generate: "billing.generate",
  invoice: "invoice.create",
  penalty: "invoice.penalty",
  automation: "billing.automation.update",
  automationRun: "billing.automation.run",
} as const;

export const billableContractStatuses = [
  "active",
  "expired",
  "terminated",
  "transferred",
] as const;

export const defaultAutomation = { enabled: false, day: 1, time: "08:00" };
