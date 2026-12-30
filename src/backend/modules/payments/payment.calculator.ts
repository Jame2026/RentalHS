import type { PaymentFilterMethod } from "../../../shared/schemas/payment.schema.ts";

/** Exact decimal ratio (num / den) with positive integer numerator and denominator. */
export function parsePositiveRate(rate: string): { num: bigint; den: bigint } {
  const trimmed = rate.trim();
  const match = /^(\d+)(?:\.(\d+))?$/.exec(trimmed);
  if (!match) throw new Error("Invalid exchange rate");
  const whole = match[1];
  const frac = match[2] ?? "";
  const den = 10n ** BigInt(frac.length);
  const num = BigInt(whole + frac);
  if (num <= 0n) throw new Error("Exchange rate must be positive");
  return { num, den };
}

/** Round non-negative rational num / den half-up to the nearest integer. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  if (den <= 0n) throw new Error("Denominator must be positive");
  if (num < 0n) return -divRoundHalfUp(-num, den);
  const q = num / den;
  const r = num % den;
  return r * 2n >= den ? q + 1n : q;
}

export function parseUsdCents(value: string): bigint {
  const trimmed = value.trim();
  if (!trimmed) return 0n;
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(trimmed);
  if (!match) throw new Error("Invalid USD amount");
  const dollars = BigInt(match[1]);
  const cents = BigInt((match[2] ?? "").padEnd(2, "0"));
  return dollars * 100n + cents;
}

export function parseKhrRiel(value: string): bigint {
  const trimmed = value.trim();
  if (!trimmed) return 0n;
  if (!/^\d+$/.test(trimmed)) throw new Error("Invalid KHR amount");
  return BigInt(trimmed);
}

export function formatUsd(cents: bigint): string {
  const neg = cents < 0n;
  const abs = neg ? -cents : cents;
  const dollars = abs / 100n;
  const rem = (abs % 100n).toString().padStart(2, "0");
  return `${neg ? "-" : ""}${dollars}.${rem}`;
}

export function formatKhr(riels: bigint): string {
  return riels.toString();
}

/** Convert integer KHR riels to USD cents at USD->KHR rate, rounded half-up to nearest cent. */
export function convertKhrToUsdCents(riels: bigint, rateStr: string): bigint {
  if (riels === 0n) return 0n;
  const { num, den } = parsePositiveRate(rateStr);
  // usd = riels / (num / den) = riels * den / num
  // cents = usd * 100 = riels * den * 100 / num
  return divRoundHalfUp(riels * den * 100n, num);
}

/** Convert USD cents to integer KHR riels at USD->KHR rate, rounded half-up. */
export function convertUsdCentsToKhr(cents: bigint, rateStr: string): bigint {
  if (cents === 0n) return 0n;
  const { num, den } = parsePositiveRate(rateStr);
  // riels = (cents / 100) * (num / den)
  return divRoundHalfUp(cents * num, 100n * den);
}

export function decimalToUsdCents(
  value: { toFixed(digits: number): string } | string | number,
): bigint {
  const text =
    typeof value === "object" && "toFixed" in value
      ? value.toFixed(2)
      : String(value);
  const neg = text.startsWith("-");
  const cents = parseUsdCents(neg ? text.slice(1) : text);
  return neg ? -cents : cents;
}

export type SplittableItem = {
  useType: "invoice" | "security_deposit";
  targetId: string;
  owedCents: bigint;
  dueDate?: string | null;
};

/**
 * Default split order:
 * 1) unpaid security deposits first
 * 2) open invoices ordered by oldest due date (then targetId)
 * 3) any leftover becomes advanceCents
 */
export function defaultSplit(
  totalUsdCents: bigint,
  items: readonly SplittableItem[],
): {
  allocations: {
    useType: "invoice" | "security_deposit";
    targetId: string;
    amountCents: bigint;
  }[];
  advanceCents: bigint;
} {
  const ordered = [...items].sort((a, b) => {
    if (a.useType !== b.useType) {
      return a.useType === "security_deposit" ? -1 : 1;
    }
    const da = a.dueDate ?? "9999-12-31";
    const db = b.dueDate ?? "9999-12-31";
    if (da !== db) return da.localeCompare(db);
    return a.targetId.localeCompare(b.targetId);
  });

  let remaining = totalUsdCents;
  const allocations: {
    useType: "invoice" | "security_deposit";
    targetId: string;
    amountCents: bigint;
  }[] = [];

  for (const item of ordered) {
    if (remaining <= 0n || item.owedCents <= 0n) continue;
    const take = remaining < item.owedCents ? remaining : item.owedCents;
    allocations.push({
      useType: item.useType,
      targetId: item.targetId,
      amountCents: take,
    });
    remaining -= take;
  }

  return { allocations, advanceCents: remaining > 0n ? remaining : 0n };
}

export function normalizeDisplayMethod(method: string): PaymentFilterMethod {
  switch (method) {
    case "cash":
      return "cash";
    case "khqr":
      return "khqr";
    case "bank":
    case "aba":
    case "acleda":
    case "wing":
      return "bank";
    default:
      return "mixed";
  }
}

export function computeDisplayMethod(methods: readonly string[]): {
  displayMethod: PaymentFilterMethod;
  label: string;
} {
  const normalized = [
    ...new Set(methods.map((m) => normalizeDisplayMethod(m))),
  ];
  if (normalized.length <= 1) {
    const only = normalized[0] ?? "cash";
    const label =
      only === "cash"
        ? "Cash"
        : only === "khqr"
          ? "KHQR"
          : only === "bank"
            ? "Bank transfer"
            : "Mixed";
    return { displayMethod: only, label };
  }
  const names = normalized.map((m) =>
    m === "cash" ? "Cash" : m === "khqr" ? "KHQR" : "Bank",
  );
  return { displayMethod: "mixed", label: names.join(" + ") };
}
