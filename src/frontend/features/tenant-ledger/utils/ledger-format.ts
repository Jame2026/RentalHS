export {
  describeEntry,
  formatLedgerDate,
  formatLedgerMoney,
} from "@/shared/utils/ledger-text";
import type { LedgerFilters } from "../types/tenant-ledger.types";

// "04/12/2026" -> "2026-12-04"; null when not a real calendar date.
export function parseDayMonthYear(value: string) {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const [, d, m, y] = match;
  const iso = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const date = new Date(iso + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso)
    ? iso
    : null;
}

export const isoToDisplay = (iso: string) =>
  iso ? iso.split("-").reverse().join("/") : "";

// Query string for API calls and the page URL; defaults are left out.
export function filterQuery(
  filters: Partial<LedgerFilters>,
  { paging = true }: { paging?: boolean } = {},
) {
  const query = new URLSearchParams();
  if (filters.from) query.set("from", filters.from);
  if (filters.to) query.set("to", filters.to);
  if (filters.currency) query.set("currency", filters.currency);
  if (paging && filters.page && filters.page > 1)
    query.set("page", String(filters.page));
  if (paging && filters.limit && filters.limit !== 25)
    query.set("limit", String(filters.limit));
  return query;
}
