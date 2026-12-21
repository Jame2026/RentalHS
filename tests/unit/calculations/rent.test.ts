import { expect, test } from "vitest";
import { sample } from "@/backend/modules/dashboard/sample";
import {
  byFloorAndUnit,
  canAssign,
  movesInOn,
  roomStatus,
  summarizeRooms,
  withTenant,
} from "@/shared/utils/room";
import { rentals } from "../../fixtures/rentals";

const today = "2026-12-21";

test("each room has exactly one status", () => {
  const status = (contractStart: string | null, maintenance = false) =>
    roomStatus({ contractStart, maintenance }, today);
  expect(status(null)).toBe("available");
  expect(status(null, true)).toBe("maintenance");
  expect(status("2026-12-21")).toBe("occupied");
  expect(status("2025-01-01")).toBe("occupied");
  // A tenant is never hidden behind maintenance.
  expect(status("2026-12-01", true)).toBe("occupied");
  // Signed, but moving in tomorrow.
  expect(status("2026-12-22")).toBe("reserved");
  expect(movesInOn("2026-12-22", today)).toBe("2026-12-22");
  expect(movesInOn("2026-12-21", today)).toBeNull();
});

test("card totals count every room and its listed rent", () => {
  expect(summarizeRooms(sample)).toEqual({
    rooms: 9,
    occupied: 6,
    available: 2,
    reserved: 0,
    maintenance: 1,
    occupancy: 67,
    rentRoll: [{ currency: "USD", totalMinor: "328000" }],
  });
});

test("no rooms is 0% occupied", () => {
  expect(summarizeRooms([])).toEqual({
    rooms: 0,
    occupied: 0,
    available: 0,
    reserved: 0,
    maintenance: 0,
    occupancy: 0,
    rentRoll: [],
  });
});

test("currencies are never added together", () => {
  const riel = { ...rentals[0], currency: "KHR", rentMinor: "600000" } as const;
  expect(summarizeRooms([riel, ...rentals]).rentRoll).toEqual([
    { currency: "USD", totalMinor: "50000" },
    { currency: "KHR", totalMinor: "600000" },
  ]);
});

test("rooms sort by floor, then in number order", () => {
  const rows = ["10", "2", "1"].map((unit) => ({ floor: 2, unit }));
  rows.push({ floor: 1, unit: "30" });
  expect(rows.sort(byFloorAndUnit).map(({ unit }) => unit)).toEqual([
    "30",
    "1",
    "2",
    "10",
  ]);
});

test("a room can be given to a tenant only while it is free", () => {
  const free = rentals[1];
  expect(canAssign(free)).toBe(true);
  expect(canAssign({ ...free, status: "maintenance" })).toBe(false);
  const booked = withTenant(free, "Dara", "2999-01-01");
  expect(booked).toMatchObject({ status: "reserved", movesIn: "2999-01-01" });
  expect(canAssign(booked)).toBe(false);
  expect(withTenant(free, "Dara").status).toBe("occupied");
  expect(withTenant(booked, "")).toEqual(free);
});
