import { fromKhmerNumber } from "@/shared/utils/khmer-number";

// Readings compared as whole numbers of 1/10,000 units, never as floats.
function units(value: string) {
  const match = /^(\d{1,12})(?:\.(\d{1,4}))?$/.exec(
    fromKhmerNumber(value.trim()),
  );
  return match && BigInt(match[1] + (match[2] ?? "").padEnd(4, "0"));
}

// A final reading is needed unless one was already taken that day, and it is
// never lower than the last one.
export function readingFits(
  typed: string,
  last: string | null,
  takenThatDay: boolean,
) {
  if (!typed.trim()) return takenThatDay;
  const value = units(typed);
  return value !== null && (last === null || value >= (units(last) ?? 0n));
}
