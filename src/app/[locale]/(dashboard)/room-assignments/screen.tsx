import { RoomAssignmentsPage } from "@/frontend/features/assignments/RoomAssignmentsPage";
import type { RoomAssignmentsView } from "@/shared/types/room-assignment.types";
import { load, pick } from "./load";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const propertyId = pick(await searchParams, "propertyId");
  const result = await load<RoomAssignmentsView>("room-assignments", {
    propertyId,
  });
  if ("problem" in result) return result.problem;
  const { data } = result;
  return <RoomAssignmentsPage key={data.property?.id} view={data} />;
}
