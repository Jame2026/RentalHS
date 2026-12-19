export const locales = ["en", "km"] as const;
export type Locale = (typeof locales)[number];
// Khmer-first: unprefixed visits land on the Khmer interface.
export const defaultLocale: Locale = "km";
