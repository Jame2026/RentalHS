import { describe, expect, it } from "vitest";
import {
  computeDisplayMethod,
  convertKhrToUsdCents,
  convertUsdCentsToKhr,
  defaultSplit,
  formatUsd,
  parseKhrRiel,
  parseUsdCents,
} from "./payment.calculator.ts";

describe("payment.calculator", () => {
  it("parses exact USD cents and KHR riels without floats", () => {
    expect(parseUsdCents("94")).toBe(9400n);
    expect(parseUsdCents("100.5")).toBe(10050n);
    expect(parseUsdCents("12.34")).toBe(1234n);
    expect(parseUsdCents("0.01")).toBe(1n);
    expect(formatUsd(10050n)).toBe("100.50");
    expect(parseKhrRiel("176000")).toBe(176000n);
    expect(() => parseKhrRiel("176000.5")).toThrow();
    expect(() => parseUsdCents("10.123")).toThrow();
  });

  it("converts KHR to USD rounded to nearest cent ($50 + 176,000៛ at 4,000៛ = $94)", () => {
    const khrUsd = convertKhrToUsdCents(176000n, "4000");
    expect(khrUsd).toBe(4400n);
    expect(5000n + khrUsd).toBe(9400n);
    // Half-up rounding check: 20៛ at 4,000៛ = $0.005 -> rounds to $0.01
    expect(convertKhrToUsdCents(20n, "4000")).toBe(1n);
    expect(convertKhrToUsdCents(19n, "4000")).toBe(0n);
    expect(convertUsdCentsToKhr(9400n, "4000")).toBe(376000n);
  });

  it("splits deposit first, then oldest invoice, then leftover advance", () => {
    const result = defaultSplit(10000n, [
      { useType: "invoice", targetId: "inv-new", owedCents: 15600n, dueDate: "2026-12-15" },
      { useType: "invoice", targetId: "inv-old", owedCents: 6000n, dueDate: "2026-11-15" },
    ]);
    expect(result.allocations).toEqual([
      { useType: "invoice", targetId: "inv-old", amountCents: 6000n },
      { useType: "invoice", targetId: "inv-new", amountCents: 4000n },
    ]);
    expect(result.advanceCents).toBe(0n);

    const withDeposit = defaultSplit(15000n, [
      { useType: "invoice", targetId: "inv-1", owedCents: 9400n, dueDate: "2026-11-01" },
      { useType: "security_deposit", targetId: "dep-1", owedCents: 5000n, dueDate: null },
    ]);
    expect(withDeposit.allocations).toEqual([
      { useType: "security_deposit", targetId: "dep-1", amountCents: 5000n },
      { useType: "invoice", targetId: "inv-1", amountCents: 9400n },
    ]);
    expect(withDeposit.advanceCents).toBe(600n);
  });

  it("classifies single and mixed payment methods", () => {
    expect(computeDisplayMethod(["cash"]).displayMethod).toBe("cash");
    expect(computeDisplayMethod(["cash", "cash"]).displayMethod).toBe("cash");
    expect(computeDisplayMethod(["khqr"]).displayMethod).toBe("khqr");
    expect(computeDisplayMethod(["bank"]).displayMethod).toBe("bank");
    expect(computeDisplayMethod(["cash", "khqr"])).toEqual({
      displayMethod: "mixed",
      label: "Cash + KHQR",
    });
  });
});
