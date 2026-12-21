import type { ContractRate } from "../types/contract.types.ts";

// "0.5" -> "$0.50/kWh", "1000" -> "1,000៛/kWh". Text only, never a float.
export function formatRate(
  { unitPrice, currency }: ContractRate,
  unit: "kWh" | "m³",
) {
  const [whole, fraction = ""] = unitPrice.split(".");
  const decimals =
    currency === "USD"
      ? "." + fraction.padEnd(2, "0")
      : fraction && "." + fraction;
  const amount = BigInt(whole).toLocaleString("en-US") + decimals;
  return `${currency === "USD" ? "$" + amount : amount + "៛"}/${unit}`;
}
