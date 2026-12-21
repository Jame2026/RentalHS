import { expect, test } from "vitest";
import { propertyInput } from "../../fixtures/property";
import { roomSchema } from "@/shared/schemas/room.schema";
import {
  propertyRoomsSchema,
  propertySchema,
} from "@/shared/schemas/property.schema";

const row = {
  propertyId: "default",
  unit: "101",
  floor: "1",
  roomTypeId: "type",
  capacity: "2",
  rent: "120.50",
  currency: "USD",
  electricityMeter: "",
  waterMeter: "",
  notes: "",
  tenant: "",
};
const ok = (change: object) =>
  roomSchema.safeParse({ ...row, ...change }).success;

test("a room needs a number, floor, type, capacity and rent", () => {
  expect(ok({})).toBe(true);
  for (const change of [
    { unit: " " },
    { floor: "" },
    { roomTypeId: "" },
    { capacity: "0" },
    { capacity: "32768" },
    { rent: "-1" },
    { rent: "100000000" },
    { rent: "1.234" },
    { currency: "PHP" },
    { extra: 1 },
  ])
    expect(ok(change), JSON.stringify(change)).toBe(false);
  expect(roomSchema.parse({ ...row, rent: "១២០" }).rent).toBe("120");
});

test("riel has no decimals and the two meters differ", () => {
  expect(ok({ currency: "KHR", rent: "600000" })).toBe(true);
  expect(ok({ currency: "KHR", rent: "600000.50" })).toBe(false);
  expect(ok({ electricityMeter: "M1", waterMeter: "M2" })).toBe(true);
  expect(ok({ electricityMeter: "M1", waterMeter: "M1" })).toBe(false);
});

test("a property code is written in capitals or left to the server", () => {
  const property = propertyInput({ name: "ផ្ទះជួល A", floors: "៣" });
  expect(propertySchema.parse(property)).toMatchObject({
    code: "",
    floors: "3",
  });
  expect(propertySchema.parse({ ...property, code: "blk-a" }).code).toBe(
    "BLK-A",
  );
  for (const change of [
    { name: " " },
    { code: "a b" },
    { type: "" },
    { floors: "0" },
    { floors: "101" },
    { floors: "1.5" },
  ])
    expect(
      propertySchema.safeParse({ ...property, ...change }).success,
      JSON.stringify(change),
    ).toBe(false);
  expect(propertyRoomsSchema.safeParse({ status: "vacant" }).success).toBe(
    false,
  );
});

test("room profile accepts free rooms, zero overrides and ground floor", () => {
  expect(
    ok({
      rent: "0",
      floor: "0",
      defaultDeposit: "0",
      electricityRateOverride: "0.1234",
      trashFeeOverride: "0",
      status: "maintenance",
      areaSqm: "12.50",
    }),
  ).toBe(true);
  for (const change of [
    { defaultDeposit: "-1" },
    { areaSqm: "0" },
    { waterRateOverride: "1.12345" },
    { status: "occupied" },
    { coverImageUrl: "javascript:alert(1)" },
    { lastWaterReading: "13" },
    { lastMeterReadingDate: "2026-02-30" },
    { bedCount: "-1" },
    { currency: "KHR", rent: "50", wifiFeeOverride: "0.5" },
  ])
    expect(ok(change)).toBe(false);
});
