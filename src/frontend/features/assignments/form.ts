import { useEffect, useState } from "react";
import type { ledgerPaymentMethods } from "@/shared/schemas/tenant-ledger.schema";
import type { LastReading } from "@/shared/types/room-assignment.types";
import { fromKhmerNumber } from "@/shared/utils/khmer-number";

export type PaymentMethod = (typeof ledgerPaymentMethods)[number];

// Readings compared as whole numbers of 1/10,000 units, never as floats.
function units(value: string) {
  const match = /^(\d{1,12})(?:\.(\d{1,4}))?$/.exec(
    fromKhmerNumber(value.trim()),
  );
  return match && BigInt(match[1] + (match[2] ?? "").padEnd(4, "0"));
}

export type ReadingProblem = "required" | "low" | "sameDay" | "older" | null;

// The same rules as the server: never below the last reading, never before it,
// and equal to it when both are from one day.
export function readingProblem(
  typed: string,
  last: LastReading,
  date: string,
  required = true,
): ReadingProblem {
  if (!typed.trim()) return required ? "required" : null;
  const value = units(typed);
  if (value === null) return "required";
  if (!last) return null;
  const before = units(last.value) ?? 0n;
  if (last.date > date) return "older";
  if (value < before) return "low";
  return last.date === date && value !== before ? "sameDay" : null;
}

// The value once typing has stopped, so a preview is not asked for on every key.
export function useSettled<T>(value: T, delay = 400) {
  const text = JSON.stringify(value);
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), delay);
    return () => clearTimeout(timer);
  }, [text, delay]);
  return { value: JSON.parse(settled) as T, waiting: settled !== text };
}
