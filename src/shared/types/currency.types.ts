import type { currencies } from "../constants/currencies.ts";
export type Currency = (typeof currencies)[number];
export type Money = { currency: Currency; amount: number };
