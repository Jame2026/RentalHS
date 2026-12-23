import { z } from "zod";

// In the order the database locks them; see the document_numbers migration.
export const documentKinds = [
  "tenant",
  "contract",
  "invoice",
  "payment",
  "receipt",
] as const;
export type DocumentKind = (typeof documentKinds)[number];

export const digitChoices = [3, 4, 5, 6, 7, 8] as const;

const rowSchema = z.strictObject({
  kind: z.enum(documentKinds),
  prefix: z.string().regex(/^[A-Z0-9]{1,10}$/),
  digits: z.number().int().min(3).max(8),
  // Null keeps the current next number, which may move while the page is open.
  next: z.number().int().min(1).max(99_999_999).nullable(),
});

export const documentNumbersSchema = z
  .strictObject({ numbers: z.array(rowSchema).length(documentKinds.length) })
  .superRefine(({ numbers }, ctx) => {
    // Two kinds with one prefix would give out the same number.
    for (const field of ["kind", "prefix"] as const)
      numbers.forEach((row, index) => {
        if (
          numbers.some(
            (other, at) => at !== index && other[field] === row[field],
          )
        )
          ctx.addIssue({
            code: "custom",
            path: ["numbers", index, field],
            message: "duplicate",
          });
      });
  });

export type DocumentNumberChange = z.infer<typeof rowSchema>;
export type DocumentNumberSetting = Omit<DocumentNumberChange, "next"> & {
  next: number;
};
export type DocumentNumberSettings = {
  numbers: DocumentNumberSetting[];
  sample: boolean;
};

/** What the next record's number looks like on the given day (YYYY-MM-DD). */
export function numberPreview(
  { kind, prefix, digits, next }: DocumentNumberSetting,
  today: string,
) {
  const stamp =
    kind === "invoice" ? today.slice(0, 7).replace("-", "") : today.slice(0, 4);
  return `${prefix}-${stamp}-${String(next).padStart(digits, "0")}`;
}
