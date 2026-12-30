"use client";

import type { OpenPaymentItem } from "@/shared/types/payment.types";

function parsePositiveRate(rate: string): { num: bigint; den: bigint } | null {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(rate.trim());
  if (!m) return null;
  const den = 10n ** BigInt((m[2] ?? "").length);
  const num = BigInt(m[1] + (m[2] ?? ""));
  return num > 0n ? { num, den } : null;
}

function divRoundHalfUp(num: bigint, den: bigint): bigint {
  const q = num / den;
  const r = num % den;
  return r * 2n >= den ? q + 1n : q;
}

export function tryParseUsdCents(value: string): bigint | null {
  const t = value.trim();
  if (!t) return 0n;
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(t);
  if (!m) return null;
  return BigInt(m[1]) * 100n + BigInt((m[2] ?? "").padEnd(2, "0"));
}

export function tryParseKhrRiel(value: string): bigint | null {
  const t = value.trim();
  if (!t) return 0n;
  if (!/^\d+$/.test(t)) return null;
  return BigInt(t);
}

export function formatUsd(cents: bigint): string {
  const abs = cents < 0n ? -cents : cents;
  return `${cents < 0n ? "-" : ""}${abs / 100n}.${(abs % 100n).toString().padStart(2, "0")}`;
}

export function formatKhrDisplay(riels: bigint): string {
  return riels.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function khrToUsdCents(riels: bigint, rate: string | null): bigint {
  if (riels === 0n || !rate) return 0n;
  const r = parsePositiveRate(rate);
  if (!r) return 0n;
  return divRoundHalfUp(riels * r.den * 100n, r.num);
}

export function usdCentsToKhr(cents: bigint, rate: string | null): bigint {
  if (cents === 0n || !rate) return 0n;
  const r = parsePositiveRate(rate);
  if (!r) return 0n;
  return divRoundHalfUp(cents * r.num, 100n * r.den);
}

export function computeDefaultSplit(
  totalUsdCents: bigint,
  items: readonly OpenPaymentItem[],
): Record<string, string> {
  let remaining = totalUsdCents;
  const out: Record<string, string> = {};
  const ordered = [...items].sort((a, b) => {
    if (a.useType !== b.useType) return a.useType === "security_deposit" ? -1 : 1;
    const da = a.dueDate ?? "9999-12-31";
    const db = b.dueDate ?? "9999-12-31";
    return da !== db ? da.localeCompare(db) : a.targetId.localeCompare(b.targetId);
  });
  for (const item of ordered) {
    const owed = tryParseUsdCents(item.amountOwedUsd) ?? 0n;
    if (remaining <= 0n || owed <= 0n) {
      out[`${item.useType}:${item.targetId}`] = "0";
      continue;
    }
    const take = remaining < owed ? remaining : owed;
    out[`${item.useType}:${item.targetId}`] =
      take % 100n === 0n ? (take / 100n).toString() : formatUsd(take);
    remaining -= take;
  }
  return out;
}
