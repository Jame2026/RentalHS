import type { ContractOccupant, PrismaClient } from "@prisma/client";
import { localDate } from "../../../shared/utils/date.ts";
import { asDate } from "../billing/billing.repository.ts";
import {
  activityRoom,
  audit,
  contractActivity,
  type Tx,
} from "./contract.common.ts";

// Closes the open stays on the old contract and opens them on the next one.
export async function moveOccupants(
  tx: Tx,
  occupants: ContractOccupant[],
  contractId: string,
  startDate: Date,
  lastDay: Date,
) {
  for (const person of occupants.filter((row) => !row.movedOutOn)) {
    const { birthDate, idNumber, tenantId, contact } = person;
    // The tenants' own rows exist already, from the contract_tenants trigger.
    if (tenantId)
      await tx.contractOccupant.updateMany({
        where: { contractId, tenantId },
        data: { birthDate, idNumber, contact },
      });
    else
      await tx.contractOccupant.create({
        data: {
          contractId,
          name: person.name,
          relationship: person.relationship,
          contact,
          birthDate,
          idNumber,
          stayFrom: startDate,
          createdById: person.createdById,
        },
      });
    await tx.contractOccupant.update({
      where: { id: person.id },
      data: {
        movedOutOn: person.stayFrom > lastDay ? person.stayFrom : lastDay,
      },
    });
  }
}

// Starts one renewal whose day has come: the old contract closes, the people
// living there and the deposit move over, and the new contract is active.
// The caller holds the room lock.
export async function startRenewal(tx: Tx, contractId: string) {
  const next = await tx.contract.findUniqueOrThrow({
    where: { id: contractId },
    include: {
      room: { select: activityRoom },
      renewedFrom: { include: { occupants: true } },
    },
  });
  if (next.status !== "scheduled") return;
  const old = next.renewedFrom;
  // The tenant left before the renewal began.
  if (!old || old.status !== "active") {
    await tx.contract.update({
      where: { id: contractId },
      data: { status: "draft" },
    });
    await contractActivity(tx, null, next, "contract.update", {
      before: { status: next.status },
      after: { status: "draft" },
    });
    return;
  }
  const lastDay = old.endDate ?? new Date(next.startDate.getTime() - 864e5);
  await tx.contract.update({
    where: { id: old.id },
    data: { status: "expired", endDate: lastDay },
  });
  await moveOccupants(tx, old.occupants, contractId, next.startDate, lastDay);
  // The same deposit now belongs to the new contract. It is not a new payment,
  // so nothing is posted and the totals do not change.
  const deposits = await tx.deposit.updateMany({
    where: { contractId: old.id },
    data: { contractId },
  });
  await tx.contract.update({
    where: { id: contractId },
    data: { status: "active" },
  });
  await contractActivity(
    tx,
    null,
    { ...old, room: next.room },
    "contract.update",
    {
      before: { status: old.status, endDate: old.endDate },
      after: { status: "expired", endDate: lastDay },
    },
  );
  await contractActivity(tx, null, next, "contract.renewal.start", {
    before: { status: next.status },
    after: { status: "active" },
  });
  await audit(tx, null, "contract.renewal.start", contractId, {
    renewedFrom: old.id,
    deposits: deposits.count,
  });
}

// The app has no scheduler, so pages that depend on current contracts call
// this first. It costs one small query when nothing is due.
export async function startDueRenewals(db: PrismaClient, today = localDate()) {
  const due = await db.contract.findMany({
    where: { status: "scheduled", startDate: { lte: asDate(today) } },
    select: { id: true, roomId: true },
  });
  for (const { id, roomId } of due)
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM rooms WHERE id = ${roomId} FOR NO KEY UPDATE`;
      await startRenewal(tx, id);
    });
  return due.length;
}
