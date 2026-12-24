import type { ContractState } from "../types/contract.types.ts";

const dayNumber = (day: string) => Date.parse(day + "T00:00:00Z") / 864e5;

export const addDays = (day: string, days: number) =>
  new Date((dayNumber(day) + days) * 864e5).toISOString().slice(0, 10);

// The last day of a stay of whole months: 24 December and 12 months end on 23
// December. A start on the 31st ends on the last day of a shorter month.
export function lastDayAfter(startDate: string, months: number) {
  const [year, month, day] = startDate.split("-").map(Number);
  const end = new Date(Date.UTC(year, month - 1 + months, day));
  if (end.getUTCDate() !== day) end.setUTCDate(0);
  else end.setUTCDate(day - 1);
  return end.toISOString().slice(0, 10);
}

// Whole days until the end date: 0 on the last day, negative afterwards.
// Null for a contract without an end date.
export function daysRemaining(endDate: string | null, today: string) {
  return endDate ? dayNumber(endDate) - dayNumber(today) : null;
}

export function contractState(
  contract: {
    status:
      | "draft"
      | "active"
      | "expired"
      | "terminated"
      | "scheduled"
      | "transferred";
    endDate: string | null;
    renewed: boolean;
    renewal: boolean;
  },
  today: string,
): ContractState {
  switch (contract.status) {
    case "draft":
      return contract.renewal ? "cancelled" : "draft";
    case "scheduled":
      return "scheduled";
    case "terminated":
      return "ended";
    case "transferred":
      return "transferred";
    case "expired":
      return contract.renewed ? "renewed" : "expired";
    default:
      return contract.endDate && contract.endDate < today
        ? "expired"
        : "active";
  }
}

// "012345678" -> "•••••5678". Short values are hidden completely.
export function maskId(value: string) {
  const letters = [...value];
  const shown = letters.length > 4 ? letters.slice(-4).join("") : "";
  return "•".repeat(Math.min(letters.length - shown.length, 8)) + shown;
}
