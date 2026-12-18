export function formatNumber(
  value: number,
  locale = "en",
  options?: Intl.NumberFormatOptions,
) {
  return new Intl.NumberFormat(locale, options).format(value);
}
