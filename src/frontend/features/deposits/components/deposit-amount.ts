import type { Currency } from "@/shared/types/currency.types";
import { fromKhmerNumber } from "@/shared/utils/khmer-number";

const patterns = {
  USD: /^(\d{1,12})(?:\.(\d{1,2}))?$/,
  KHR: /^(\d{1,12})$/,
};
const digits = { USD: 2, KHR: 0 };

// A typed amount in minor units, or null when it is not a positive amount the
// currency can hold.
export function parseTyped(value: string, currency: Currency) {
  const match = patterns[currency].exec(fromKhmerNumber(value.trim()));
  if (!match) return null;
  const minor = BigInt(
    match[1] + (match[2] ?? "").padEnd(digits[currency], "0"),
  );
  return minor > 0n ? minor : null;
}

// "12050" cents -> "120.50", to fill an amount field.
export function toTyped(minor: string, currency: Currency) {
  const places = digits[currency];
  if (!places) return minor;
  const text = minor.padStart(places + 1, "0");
  return text.slice(0, -places) + "." + text.slice(-places);
}

export const smaller = (a: string, b: string) =>
  BigInt(a) < BigInt(b) ? a : b;
