import type { Prisma } from "@prisma/client";
import { localDate } from "../../shared/utils/date.ts";
import { roomStatus } from "../../shared/utils/room.ts";

type Tx = Prisma.TransactionClient;

async function statuses(tx: Tx, roomIds: string[]) {
  const rooms = await tx.room.findMany({
    where: { id: { in: roomIds } },
    select: {
      id: true,
      maintenance: true,
      contracts: {
        where: { status: "active" },
        take: 1,
        select: { startDate: true },
      },
    },
  });
  const today = localDate();
  return new Map(
    rooms.map(({ id, maintenance, contracts: [contract] }) => {
      const contractStart =
        contract?.startDate.toISOString().slice(0, 10) ?? null;
      return [id, roomStatus({ contractStart, maintenance }, today)];
    }),
  );
}

// Wrap every change that can alter a room's status in this, inside its own
// transaction and after the rooms are locked. It saves the change with its
// time and user. Steps in between, such as closing one contract before the
// next one opens, are not recorded.
export async function recordRoomStatus<T>(
  tx: Tx,
  roomIds: string[],
  userId: string | null,
  change: () => Promise<T>,
): Promise<T> {
  const before = await statuses(tx, roomIds);
  const result = await change();
  const after = await statuses(tx, roomIds);
  const data = [...before].flatMap(([roomId, oldStatus]) => {
    const newStatus = after.get(roomId);
    return newStatus && newStatus !== oldStatus
      ? [{ roomId, oldStatus, newStatus, changedById: userId }]
      : [];
  });
  if (data.length) await tx.roomStatusHistory.createMany({ data });
  return result;
}
