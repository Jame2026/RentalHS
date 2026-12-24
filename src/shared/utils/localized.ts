// A tenant or property name in the reader's language. The English name stands
// in when no Khmer name was saved.
export const localName = (
  name: string,
  nameKm: string | null | undefined,
  locale: string,
) => (locale === "km" && nameKm) || name;

// Amounts in the other currency at a rate quoted as riel for one dollar, from
// cents to whole riel or back. Null without a rate.
export function otherMinor(
  minor: string,
  currency: "USD" | "KHR",
  rate: string | null,
) {
  if (!rate) return null;
  const [whole, fraction = ""] = rate.split(".");
  const units = BigInt(whole + fraction);
  const scale = 10n ** BigInt(fraction.length);
  if (units <= 0n) return null;
  const value = BigInt(minor);
  const [top, bottom] =
    currency === "USD"
      ? [value * units, 100n * scale]
      : [value * 100n * scale, units];
  const sign = top < 0n ? -1n : 1n;
  return (sign * ((2n * top * sign + bottom) / (2n * bottom))).toString();
}
