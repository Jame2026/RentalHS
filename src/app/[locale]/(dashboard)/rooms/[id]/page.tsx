import { notFound } from "next/navigation";
import { AppError } from "@/backend/errors/app-error";
import { getRoom } from "@/backend/modules/rooms";
import { RoomPage } from "@/frontend/features/rooms/RoomPage";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const room = await getRoom(id).catch((error: unknown) => {
    // A room the user may not see is reported the same way as a missing one.
    if (
      error instanceof AppError &&
      (error.code === "NOT_FOUND" || error.code === "FORBIDDEN")
    )
      return null;
    throw error;
  });
  if (!room) notFound();
  return <RoomPage key={id} room={room} />;
}
