export const locales = ["en", "km"] as const;
export type Locale = (typeof locales)[number];
// Used for unprefixed visits without a saved or browser language.
export const defaultLocale: Locale = "en";
