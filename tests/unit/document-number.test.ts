import { expect, test } from "vitest";
import {
  documentKinds,
  documentNumbersSchema,
  numberPreview,
} from "@/shared/schemas/document-number.schema";

const numbers = documentKinds.map((kind, index) => ({
  kind,
  prefix: "P" + index,
  digits: 4,
  next: null as number | null,
}));
const accepts = (change: object) =>
  documentNumbersSchema.safeParse({
    numbers: numbers.map((row, index) => (index ? row : { ...row, ...change })),
  }).success;

test("numbering accepts plain prefixes, 3 to 8 digits and numbers from 1", () => {
  expect(accepts({})).toBe(true);
  expect(accepts({ prefix: "ABC2026", digits: 8, next: 99_999_999 })).toBe(
    true,
  );
  for (const change of [
    { prefix: "" },
    { prefix: "tn" },
    { prefix: "T-N" },
    { prefix: "ABCDEFGHIJK" },
    { digits: 2 },
    { digits: 9 },
    { next: 0 },
    { next: 1.5 },
    { next: 100_000_000 },
    // Taken by the next kind.
    { prefix: "P1" },
    { kind: "contract" },
  ])
    expect(accepts(change), JSON.stringify(change)).toBe(false);
});

test("the preview pads the number and keeps longer ones whole", () => {
  const row = { kind: "tenant" as const, prefix: "TN", digits: 4, next: 1 };
  expect(numberPreview(row, "2026-12-23")).toBe("TN-2026-0001");
  expect(numberPreview({ ...row, next: 12345 }, "2026-12-23")).toBe(
    "TN-2026-12345",
  );
  expect(numberPreview({ ...row, kind: "invoice" }, "2026-12-23")).toBe(
    "TN-202612-0001",
  );
});
