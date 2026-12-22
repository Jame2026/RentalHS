import { test, expect } from "vitest";
import {
  formsSchema,
  initialForms,
  readCatalog,
} from "@/shared/schemas/property-forms";
import {
  initialRoomForms,
  readRoomCatalog,
  roomFormsSchema,
} from "@/shared/schemas/room-forms";

test("stored templates survive field-list changes", () => {
  const standard = initialForms.forms[0];
  expect(
    readCatalog({
      version: 3,
      forms: [{ ...standard, hidden: ["ownerEmail", "name", "gone"] }],
    }),
  ).toEqual({ version: 3, forms: [{ ...standard, hidden: ["ownerEmail"] }] });
  expect(readCatalog({ version: 4, forms: "broken" })).toEqual({
    ...initialForms,
    version: 4,
  });
  expect(readCatalog(null)).toEqual(initialForms);
});

test("property templates can hide optional fields, never required or unknown keys", () => {
  const standard = initialForms.forms[0];
  const catalog = (hidden: string[]) => ({
    version: 1,
    forms: [{ ...standard, hidden }],
  });
  expect(
    formsSchema.safeParse(
      catalog(["ownerEmail", "billing.bankName", "amenities.wifi"]),
    ).success,
  ).toBe(true);
  for (const key of [
    "name",
    "billing.waterRate",
    "ownerPhone",
    "notAField",
    "code",
  ]) {
    expect(formsSchema.safeParse(catalog([key])).success).toBe(false);
  }
  expect(formsSchema.safeParse({ version: 1, forms: [] }).success).toBe(true);
  expect(
    formsSchema.safeParse({ version: 1, forms: [standard, standard] }).success,
  ).toBe(false);
});

test("room templates hide optional room fields only", () => {
  const standard = initialRoomForms.forms[0];
  const catalog = (hidden: string[]) => ({
    version: 1,
    forms: [{ ...standard, hidden }],
  });
  expect(
    roomFormsSchema.safeParse(catalog(["notes", "galleryImages"])).success,
  ).toBe(true);
  for (const key of ["unit", "rent", "propertyId", "ownerEmail"])
    expect(roomFormsSchema.safeParse(catalog([key])).success).toBe(false);
  expect(
    readRoomCatalog({ version: 2, forms: [{ ...standard, hidden: ["rent"] }] }),
  ).toEqual({ version: 2, forms: [standard] });
});
