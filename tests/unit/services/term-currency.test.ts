import { expect, test } from "vitest";
import {
  termCurrency,
  validRate,
} from "@/frontend/features/contracts/components/term-currency";

test("a new amount is in riel in Khmer, and in the contract currency in English", () => {
  expect(termCurrency(null, "USD", "km")).toBe("KHR");
  expect(termCurrency(null, "USD", "en")).toBe("USD");
  expect(termCurrency(null, "KHR", "en")).toBe("KHR");
  expect(termCurrency({ value: "0", currency: "USD" }, "USD", "km")).toBe(
    "KHR",
  );
});

test("a saved amount keeps its currency in both languages", () => {
  for (const locale of ["en", "km"])
    for (const currency of ["USD", "KHR"] as const)
      expect(termCurrency({ value: "500", currency }, "USD", locale)).toBe(
        currency,
      );
});

test("a dollar rate typed as riel is refused", () => {
  expect(validRate("0.25", "USD")).toBe(true);
  expect(validRate("0.25", "KHR")).toBe(false);
  expect(validRate("១០០០", "KHR")).toBe(true);
  expect(validRate("730.5", "KHR")).toBe(true);
  expect(validRate("0", "KHR")).toBe(true);
  expect(validRate("", "KHR")).toBe(true);
});
