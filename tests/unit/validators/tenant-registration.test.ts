import { expect, test } from "vitest";
import { tenantRegistrationSchema } from "../../../src/shared/schemas/tenant-registration.schema.ts";

const valid = {
  requestKey: "6f1c1d1e-2a3b-4c5d-8e9f-001122334455",
  name: " សុខ ដារ៉ា ",
  phone: "012 345 678",
  email: "",
  gender: "",
  birthDate: "",
  emergency: { name: "", relationship: "", phone: "" },
  tenantId: "",
  propertyId: "",
  roomId: "room",
  startDate: "2026-12-21",
  endDate: "",
  rent: "120",
  currency: "USD",
  electricity: { serial: "", value: "" },
  water: { serial: "", value: "" },
  fees: [],
  deposit: "",
  advance: "",
  method: "cash",
  reference: "",
};
const failingPaths = (change: object) =>
  tenantRegistrationSchema
    .safeParse({ ...valid, ...change })
    .error?.issues.map((issue) => issue.path.join(".")) ?? [];

test("keeps the phone's leading zero and reads Khmer digits", () => {
  const parsed = tenantRegistrationSchema.parse({
    ...valid,
    phone: "០១២ ៣៤៥ ៦៧៨",
    rent: "១២០.៥០",
  });
  expect(parsed.name).toBe("សុខ ដារ៉ា");
  expect(parsed.phone).toBe("012 345 678");
  expect(parsed.rent).toBe("120.50");
});

test("reports the field that needs correcting", () => {
  expect(failingPaths({ name: " " })).toEqual(["name"]);
  expect(failingPaths({ phone: "12a" })).toEqual(["phone"]);
  expect(failingPaths({ phone: "" })).toEqual(["phone"]);
  expect(failingPaths({ birthDate: "2999-01-01" })).toEqual(["birthDate"]);
  expect(failingPaths({ gender: "x" })).toEqual(["gender"]);
  expect(
    failingPaths({ emergency: { name: "", relationship: "Aunt", phone: "" } }),
  ).toEqual(["emergency.name", "emergency.phone"]);
  expect(failingPaths({ rent: "" })).toEqual(["rent"]);
  expect(failingPaths({ rent: "0.00" })).toEqual(["rent"]);
  expect(failingPaths({ rent: "-5" })).toEqual(["rent"]);
  expect(failingPaths({ deposit: "10.005" })).toEqual(["deposit"]);
  expect(failingPaths({ endDate: "2026-12-20" })).toEqual(["endDate"]);
  expect(failingPaths({ water: { serial: "", value: "-1" } })).toEqual([
    "water.value",
  ]);
  expect(failingPaths({ fees: [{ description: "", amount: "5" }] })).toEqual([
    "fees.0.description",
  ]);
});

test("riel amounts are whole and unknown fields are refused", () => {
  expect(
    failingPaths({
      currency: "KHR",
      rent: "400000.5",
      fees: [{ description: "Internet", amount: "20000.5" }],
    }),
  ).toEqual(["rent", "fees.0.amount"]);
  expect(failingPaths({ currency: "KHR", rent: "400000" })).toEqual([]);
  expect(
    tenantRegistrationSchema.safeParse({ ...valid, ownerId: "x" }).success,
  ).toBe(false);
});

test("a tenant without a room carries no contract details", () => {
  const person = { roomId: "", rent: "" };
  expect(failingPaths(person)).toEqual([]);
  expect(failingPaths({ ...person, deposit: "10" })).toEqual(["roomId"]);
});
