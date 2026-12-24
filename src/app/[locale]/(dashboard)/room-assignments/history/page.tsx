import {
  AssignmentHistoryPage,
  type HistoryFilters,
} from "@/frontend/features/assignments/AssignmentHistoryPage";
import { assignmentHistorySchema } from "@/shared/schemas/room-assignment.schema";
import type { AssignmentHistory } from "@/shared/types/room-assignment.types";
import { load, pick } from "../load";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filters: HistoryFilters = {};
  for (const key of ["propertyId", "action", "q", "from", "to"] as const) {
    const value = pick(params, key);
    // One wrong value in a link does not lose the others.
    if (assignmentHistorySchema.safeParse({ [key]: value }).success && value)
      filters[key] = value;
  }
  const page = assignmentHistorySchema.safeParse({
    page: pick(params, "page"),
  });
  const result = await load<AssignmentHistory>("room-assignments/history", {
    ...filters,
    page: String(page.success ? page.data.page : 1),
  });
  if ("problem" in result) return result.problem;
  return <AssignmentHistoryPage data={result.data} filters={filters} />;
}
