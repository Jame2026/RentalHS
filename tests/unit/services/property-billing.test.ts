import { Prisma } from "@prisma/client";
import { expect, test } from "vitest";
import { dueDate } from "@/backend/modules/billing/billing.generator";
import {
  monthlyFees,
  roomRate,
  propertyPenalty,
  type BillingDefaults,
} from "@/backend/modules/billing/billing.fees";
import { propertySchema } from "@/shared/schemas/property.schema";
import { fullAddress } from "@/shared/utils/address";
import { standardDeposit } from "@/shared/utils/deposit";
import { propertyBilling, propertyInput } from "../../fixtures/property";

const decimal = (value: string) => new Prisma.Decimal(value);
const defaults = (extra: Partial<BillingDefaults> = {}): BillingDefaults => ({
  currency: "USD",
  trashFee: decimal("1"),
  wifiFee: decimal("5"),
  motorbikeFee: decimal("2.5"),
  carFee: decimal("20"),
  commonFee: decimal("0"),
  dueDay: 5,
  graceDays: 3,
  lateFeeType: null,
  lateFeeValue: null,
  ...extra,
});
const ok = (change: object) =>
  propertySchema.safeParse({ ...propertyInput(), ...change }).success;
const bills = (change: object) =>
  ok({ billing: { ...propertyBilling(), ...change } });

test("a contract's fee comes first, then the property's, then none", () => {
  const contract = { motorbikes: 2, cars: 0, fees: [] };
  const amounts = (fees: ReturnType<typeof monthlyFees>) =>
    fees.map((fee) => [fee.kind, fee.amountMinor, fee.isDefault]);
  expect(amounts(monthlyFees(contract, defaults()))).toEqual([
    ["trash", 100n, true],
    ["internet", 500n, true],
    ["other", 500n, true],
  ]);
  const own = (kind: "trash" | "internet", amountMinor: bigint) => ({
    kind,
    description: kind,
    amountMinor,
    currency: "USD" as const,
  });
  // 0 on the contract cancels the property's fee.
  const fees = [own("internet", 800n), own("trash", 0n)];
  expect(
    amounts(monthlyFees({ motorbikes: 0, cars: 1, fees }, defaults())),
  ).toEqual([
    ["internet", 800n, false],
    ["other", 2000n, true],
  ]);
});

test("a property's late fee replaces the rule in settings", () => {
  expect(propertyPenalty(defaults())).toBeUndefined();
  expect(propertyPenalty(defaults({ lateFeeType: "none" }))).toBeNull();
  expect(
    propertyPenalty(
      defaults({ lateFeeType: "percentage", lateFeeValue: decimal("2.5") }),
    ),
  ).toMatchObject({ method: "percent", amount: 250, graceDays: 3 });
  expect(
    propertyPenalty(
      defaults({ lateFeeType: "fixed", lateFeeValue: decimal("5") }),
    ),
  ).toMatchObject({ method: "fixed", amount: 500 });
});

test("a due day past the end of the month is its last day", () => {
  const due = (today: string, day: number) =>
    dueDate(today, day, 7).toISOString().slice(0, 10);
  expect(due("2027-02-10", 31)).toBe("2027-02-28");
  expect(due("2028-02-10", 30)).toBe("2028-02-29");
  expect(due("2027-04-30", 31)).toBe("2027-04-30");
  expect(due("2026-12-10", 5)).toBe("2027-01-05");
  expect(due("2027-01-31", 30)).toBe("2027-02-28");
});

test("the standard deposit is exact", () => {
  expect(standardDeposit("100.50", "1.5", "USD")).toBe("150.75");
  expect(standardDeposit("0.01", "0.5", "USD")).toBe("0.01");
  expect(standardDeposit("600000", "2", "KHR")).toBe("1200000");
  expect(standardDeposit("", "1", "USD")).toBeNull();
  expect(standardDeposit("100", null, "USD")).toBeNull();
});

test("the property form checks every required and limited field", () => {
  expect(ok({})).toBe(true);
  for (const name of [
    "name",
    "address",
    "district",
    "province",
    "country",
    "ownerName",
    "ownerPhone",
  ])
    expect(ok({ [name]: " " }), name).toBe(false);
  for (const change of [
    { status: "closed" },
    { code: "A".repeat(33) },
    { latitude: "11.5564" },
    { latitude: "91", longitude: "104" },
    { mapsUrl: "javascript:alert(1)" },
    { amenities: ["helipad"] },
    { curfew: "24:00" },
  ])
    expect(ok(change), JSON.stringify(change)).toBe(false);
  expect(ok({ latitude: "11.5564", longitude: "104.9282" })).toBe(true);
  expect(ok({ billing: null })).toBe(true);
  for (const change of [
    { electricityRate: "" },
    { electricityRate: "0.12345" },
    { waterRate: "-1" },
    { dueDay: "0" },
    { dueDay: "32" },
    { lateFeeType: "fixed" },
    { lateFeeType: "percentage", lateFeeValue: "100.01" },
    { currency: "KHR", trashFee: "0.5" },
  ])
    expect(bills(change), JSON.stringify(change)).toBe(false);
  expect(bills({ dueDay: "31", waterBasis: "person" })).toBe(true);
  expect(bills({ lateFeeType: "percentage", lateFeeValue: "100" })).toBe(true);
});

test("an address skips the parts that are missing", () => {
  expect(
    fullAddress({
      address: "12, St. 271",
      commune: null,
      district: "Khan Chamkarmon",
      province: "Phnom Penh",
      postalCode: "120101",
      country: "Cambodia",
    }),
  ).toBe("12, St. 271, Khan Chamkarmon, Phnom Penh 120101, Cambodia");
});

test("room charges respect explicit zero and lease fees", () => {
  const room = {
    currency: "USD" as const,
    electricityRateOverride: decimal("0"),
    waterRateOverride: null,
    trashFeeOverride: decimal("0"),
    wifiFeeOverride: decimal("3.50"),
  };
  const terms = { motorbikes: 0, cars: 0, fees: [] };
  expect(roomRate(room, "electricity")).toEqual({
    unitPrice: "0",
    currency: "USD",
  });
  expect(roomRate(room, "water")).toBeNull();
  expect(
    monthlyFees(terms, defaults(), room).map((row) => row.amountMinor),
  ).toEqual([350n]);
  expect(
    monthlyFees(
      {
        ...terms,
        fees: [
          {
            kind: "internet",
            currency: "USD",
            amountMinor: 99n,
            description: "Wi-Fi",
          },
        ],
      },
      defaults(),
      room,
    ).map((row) => row.amountMinor),
  ).toEqual([99n]);
});
