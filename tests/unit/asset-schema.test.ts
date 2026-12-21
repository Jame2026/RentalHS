import { expect, test } from "vitest";
import {
  allowedStatusTransitions,
  assetCreateSchema,
  assetTransferSchema,
} from "@/shared/schemas/asset.schema";

const validAc = {
  propertyId: "prop1",
  roomId: "room1",
  name: "Samsung Inverter AC 1.5HP",
  category: "APPLIANCE",
  trackingMode: "INDIVIDUAL",
  locationType: "ROOM",
  quantity: 1,
  condition: "NEW",
  trackingStatus: "IN_USE",
  purchaseDate: "2026-01-10",
  warrantyExpiryDate: "2028-01-10",
  purchasePrice: "420.00",
  replacementCost: "420.00",
  usefulLifeMonths: 60,
  serviceIntervalDays: 180,
};

test("accepts valid INDIVIDUAL room asset", () => {
  const result = assetCreateSchema.safeParse(validAc);
  expect(result.success).toBe(true);
});

test("rejects INDIVIDUAL asset with quantity !== 1", () => {
  const result = assetCreateSchema.safeParse({ ...validAc, quantity: 2 });
  expect(result.success).toBe(false);
});

test("allows BULK asset with quantity > 1 in STORAGE with locationDetail", () => {
  const result = assetCreateSchema.safeParse({
    propertyId: "prop1",
    name: "Room keys",
    category: "ACCESS_SECURITY",
    trackingMode: "BULK",
    locationType: "STORAGE",
    locationDetail: "Shelf B2",
    quantity: 10,
  });
  expect(result.success).toBe(true);
});

test("enforces roomId vs locationDetail rules", () => {
  expect(
    assetCreateSchema.safeParse({ ...validAc, roomId: null }).success,
  ).toBe(false);
  expect(
    assetCreateSchema.safeParse({
      ...validAc,
      locationType: "STORAGE",
      roomId: "room1",
      locationDetail: "Shelf A",
    }).success,
  ).toBe(false);
  expect(
    assetCreateSchema.safeParse({
      ...validAc,
      locationType: "COMMON_AREA",
      roomId: null,
      locationDetail: "",
    }).success,
  ).toBe(false);
});

test("rejects warrantyExpiryDate before purchaseDate", () => {
  const result = assetCreateSchema.safeParse({
    ...validAc,
    purchaseDate: "2026-06-01",
    warrantyExpiryDate: "2026-05-01",
  });
  expect(result.success).toBe(false);
});

test("validates transfer destination rules", () => {
  expect(
    assetTransferSchema.safeParse({
      quantityMoved: 1,
      toLocationType: "ROOM",
      toRoomId: "room2",
      reason: "ROOM_SWAP",
    }).success,
  ).toBe(true);
  expect(
    assetTransferSchema.safeParse({
      quantityMoved: 1,
      toLocationType: "ROOM",
      reason: "ROOM_SWAP",
    }).success,
  ).toBe(false);
  expect(
    assetTransferSchema.safeParse({
      quantityMoved: 1,
      toLocationType: "STORAGE",
      toLocationDetail: "Main shelf",
      reason: "REPAIR_OUT",
    }).success,
  ).toBe(true);
});

test("DISPOSED is a terminal trackingStatus", () => {
  expect(allowedStatusTransitions.DISPOSED).toEqual([]);
  expect(allowedStatusTransitions.IN_USE).toContain("UNDER_REPAIR");
  expect(allowedStatusTransitions.IN_STORAGE).toContain("IN_USE");
});
