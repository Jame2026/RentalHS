import type { ContractFeeKind, Prisma } from "@prisma/client";
import type { Currency } from "../../../shared/types/currency.types.ts";
import type { MonthlyFee } from "../../../shared/types/contract.types.ts";
import type { PenaltyRule } from "../../../shared/schemas/billing.schema.ts";
import { toMinor } from "./billing.calculator.ts";

// The property columns monthly invoices need.
export const billingDefaults = {
  currency: true,
  trashFee: true,
  wifiFee: true,
  motorbikeFee: true,
  carFee: true,
  commonFee: true,
  dueDay: true,
  graceDays: true,
  lateFeeType: true,
  lateFeeValue: true,
} satisfies Prisma.PropertySelect;
export type BillingDefaults = Prisma.PropertyGetPayload<{
  select: typeof billingDefaults;
}>;

export const roomTerms = {
  currency: true,
  electricityRateOverride: true,
  waterRateOverride: true,
  trashFeeOverride: true,
  wifiFeeOverride: true,
} satisfies Prisma.RoomSelect;
type RoomTerms = Prisma.RoomGetPayload<{ select: typeof roomTerms }>;
export function roomRate(room: RoomTerms, kind: "electricity" | "water") {
  const price =
    kind === "water" ? room.waterRateOverride : room.electricityRateOverride;
  return price
    ? { unitPrice: price.toString(), currency: room.currency }
    : null;
}

// Fixed monthly fees and the name each carries on invoices. Water has no
// property default here: its flat charge is a utility rate.
export const feeNames = {
  water: "ទឹក · Water (fixed)",
  trash: "សំរាម · Trash",
  internet: "Internet",
  maintenance: "ថែទាំ · Maintenance",
} as const;
const shared = {
  trash: "trashFee",
  internet: "wifiFee",
  maintenance: "commonFee",
} as const;
const parking = [
  ["motorbikes", "motorbikeFee", "ចតម៉ូតូ · Motorbike parking"],
  ["cars", "carFee", "ចតឡាន · Car parking"],
] as const;

// What a contract pays each month beside rent and usage: its own fee first,
// then the property's default, then nothing. A fee of 0 on the contract
// cancels the default.
export function monthlyFees(
  contract: {
    motorbikes: number;
    cars: number;
    fees: {
      kind: ContractFeeKind;
      description: string;
      amountMinor: bigint;
      currency: Currency;
    }[];
  },
  property: BillingDefaults,
  room?: RoomTerms,
): (Omit<MonthlyFee, "amountMinor"> & { amountMinor: bigint })[] {
  const own = contract.fees.map((fee) => ({ ...fee, isDefault: false }));
  const { currency } = property;
  const rows = [...own];
  const add = (
    kind: ContractFeeKind,
    description: string,
    amountMinor: bigint,
  ) => rows.push({ kind, description, amountMinor, currency, isDefault: true });
  for (const kind of ["trash", "internet", "maintenance"] as const)
    if (!own.some((fee) => fee.kind === kind)) {
      const override =
        kind === "trash"
          ? room?.trashFeeOverride
          : kind === "internet"
            ? room?.wifiFeeOverride
            : null;
      if (override && room)
        rows.push({
          kind,
          description: feeNames[kind],
          amountMinor: toMinor(override.toString(), room.currency),
          currency: room.currency,
          isDefault: true,
        });
      else
        add(
          kind,
          feeNames[kind],
          toMinor(property[shared[kind]].toString(), currency),
        );
    }
  for (const [count, price, name] of parking)
    add(
      "other",
      `${name} × ${contract[count]}`,
      BigInt(contract[count]) * toMinor(property[price].toString(), currency),
    );
  return rows.filter((fee) => fee.amountMinor > 0n);
}

type Rule = Omit<PenaltyRule, "approvedAt">;

// The property's late fee. Undefined when it was never set, so the rule in
// settings applies; null when the property charges none.
export function propertyPenalty(
  property: BillingDefaults,
): Rule | null | undefined {
  const { lateFeeType, lateFeeValue, graceDays, currency } = property;
  if (!lateFeeType) return undefined;
  if (lateFeeType === "none" || !lateFeeValue?.gt(0)) return null;
  return {
    method: lateFeeType === "fixed" ? "fixed" : "percent",
    // Hundredths of a percent, or minor units.
    amount: Number(
      lateFeeType === "fixed"
        ? toMinor(lateFeeValue.toString(), currency)
        : lateFeeValue.mul(100),
    ),
    currency,
    graceDays,
  };
}
