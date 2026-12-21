import type { ContractRate } from "../types/contract.types.ts";

// "0.5" -> "$0.50/kWh", "1000" -> "1,000៛/kWh". Text only, never a float.
export function formatRate(
  {
    unitPrice,
    currency,
  }: Pick<ContractRate, "unitPrice" | "currency"> & Partial<ContractRate>,
  unit: string,
) {
  const [whole, fraction = ""] = unitPrice.split(".");
  const decimals =
    currency === "USD"
      ? "." + fraction.padEnd(2, "0")
      : fraction && "." + fraction;
  const amount = BigInt(whole).toLocaleString("en-US") + decimals;
  return `${currency === "USD" ? "$" + amount : amount + "៛"}/${unit}`;
}

// The unit a water rate is charged by: "m³", or a message key.
export const waterUnit = (
  rate: Pick<ContractRate, "basis"> | null,
  t: (key: string) => string,
) => (!rate || rate.basis === "metered" ? "m³" : t("rateUnit_" + rate.basis));
