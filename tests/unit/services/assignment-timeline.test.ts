import { describe, expect, test } from "vitest";
import {
  timelineBar,
  timelineMonths,
  timelinePosition,
} from "@/frontend/features/assignments/timeline";
import { sampleAssignments } from "@/backend/modules/assignments/assignment.sample";

describe("assignment calendar", () => {
  const today = "2026-12-24";
  const [first, ...rest] = timelineMonths(today);
  const { rooms } = sampleAssignments(today);
  const occupied = rooms.find((room) => room.stay)!;
  const bar = (startDate: string, endDate: string | null) =>
    timelineBar(
      { ...occupied, stay: { ...occupied.stay!, startDate, endDate } },
      today,
      first,
    );

  test("shows twelve months from two before today, across a new year", () => {
    expect(first).toBe("2026-10-01");
    expect(rest).toHaveLength(11);
    expect(rest.at(-1)).toBe("2027-09-01");
    expect(timelineMonths("2027-01-31")[0]).toBe("2026-11-01");
  });

  test("a bar covers its last day and is cut at the edges", () => {
    expect(timelinePosition("2027-01-01", first)).toBe(25);
    const stay = bar("2026-11-01", "2027-01-31");
    expect(stay.left).toBeCloseTo(100 / 12);
    expect(stay.width).toBeCloseTo(25);
    expect(bar("2026-01-10", null)).toEqual({ left: 0, width: 100 });
  });

  test("an expired stay runs to today and a free room starts today", () => {
    const now = timelinePosition(today, first);
    const expired = bar("2026-01-01", "2026-11-30");
    expect(expired.width).toBeCloseTo(timelinePosition("2026-12-25", first));
    const free = rooms.find((room) => room.status === "available")!;
    expect(timelineBar(free, today, first).left).toBe(now);
  });
});
