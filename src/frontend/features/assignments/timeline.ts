import type { AssignmentRoom } from "@/shared/types/room-assignment.types";
import { addDays } from "@/shared/utils/contract";

export const monthCount = 12;
const monthsBefore = 2;
const parts = (day: string) => day.split("-").map(Number);

// Twelve months from two before today, each as YYYY-MM-01.
export function timelineMonths(today: string) {
  const [year, month] = parts(today);
  return Array.from({ length: monthCount }, (_, index) =>
    new Date(Date.UTC(year, month - 1 - monthsBefore + index, 1))
      .toISOString()
      .slice(0, 10),
  );
}

// Where the start of a day falls, in percent. Every month is equally wide.
// Days outside the twelve months stop at the edge.
export function timelinePosition(day: string, firstMonth: string) {
  const [year, month, date] = parts(day);
  const [firstYear, first] = parts(firstMonth);
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const months =
    (year - firstYear) * 12 + (month - first) + (date - 1) / length;
  return Math.min(100, Math.max(0, (months / monthCount) * 100));
}

// The bar of a room. A stay runs through its last day, or to today when the
// contract is over and the tenant is still there. Other rooms start today.
export function timelineBar(
  { stay }: AssignmentRoom,
  today: string,
  firstMonth: string,
) {
  const at = (day: string) => timelinePosition(day, firstMonth);
  const last = stay?.endDate && (stay.endDate < today ? today : stay.endDate);
  const left = at(stay ? stay.startDate : today);
  const right = last ? at(addDays(last, 1)) : 100;
  return { left, width: right - left };
}
