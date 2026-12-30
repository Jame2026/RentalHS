import type { PrismaClient } from "@prisma/client";
import type {
  ConfirmTransferInput,
  TransferInput,
} from "../../../shared/schemas/room-assignment.schema.ts";
import type { CheckoutIssue } from "../../../shared/types/contract.types.ts";
import type {
  AssignmentResult,
  TransferPreview,
} from "../../../shared/types/room-assignment.types.ts";
import { localDate } from "../../../shared/utils/date.ts";
import { recordRoomStatus } from "../../database/room-status.ts";
import { logActivity } from "../audit-logs/activity.service.ts";
import { AppError } from "../../errors/app-error.ts";
import { divideRounded } from "../billing/billing.calculator.ts";
import { allocateAdvance } from "../billing/billing.generator.ts";
import {
  asDate,
  dayOf,
  loadPolicy,
  periodDates,
} from "../billing/billing.repository.ts";
import {
  finalBill,
  finalReadings,
  saveFinalBill,
  shownLines,
} from "../contracts/contract.checkout.ts";
import {
  isUniqueViolation,
  lockContract,
  type ContractActor,
  type Tx,
} from "../contracts/contract.common.ts";
import { moveOccupants } from "../contracts/contract.rollover.ts";
import { heldDeposits } from "../contracts/contract.settlement.ts";
import { settleDepositIn } from "../deposits/deposit.repository.ts";
import { decimalString } from "../tenant-ledger/tenant-ledger.calculator.ts";
import { postDeposit } from "../tenant-ledger/tenant-ledger.posting.ts";
import { minorOf } from "../tenant-ledger/tenant-ledger.repository.ts";
import { audit, linkReadings, openReadings } from "./assignment.common.ts";

type Actor = ContractActor & { preview?: boolean };
type Found = { contractId: string; roomId: string; propertyId: string };

async function findStay(tx: Tx, actor: Actor, id: string): Promise<Found> {
  const stay = await tx.roomAssignment.findFirst({
    where: {
      id,
      room: { floor: { propertyId: { in: [...actor.propertyIds] } } },
    },
    select: {
      contractId: true,
      roomId: true,
      room: { select: { floor: { select: { propertyId: true } } } },
    },
  });
  if (!stay) throw new AppError("NOT_FOUND");
  return { ...stay, propertyId: stay.room.floor.propertyId };
}

async function newRoom(tx: Tx, stay: Found, roomId: string, date: string) {
  const room = await tx.room.findFirst({
    where: {
      id: roomId,
      archivedAt: null,
      floor: { propertyId: stay.propertyId },
    },
    select: {
      id: true,
      unit: true,
      rent: true,
      currency: true,
      capacity: true,
      maintenance: true,
      contracts: {
        where: {
          OR: [
            { status: { in: ["active", "scheduled"] } },
            {
              status: { in: ["expired", "terminated", "transferred"] },
              endDate: { gt: asDate(date) },
            },
          ],
        },
        select: { id: true },
      },
    },
  });
  if (!room) throw new AppError("NOT_FOUND");
  if (room.contracts.length) throw new AppError("ROOM_OCCUPIED");
  if (room.maintenance) throw new AppError("ROOM_MAINTENANCE");
  return room;
}

async function run(
  tx: Tx,
  actor: Actor,
  id: string,
  stay: Found,
  input: TransferInput,
  requestKey: string,
  today: string,
): Promise<TransferPreview> {
  const contract = await lockContract(tx, actor, stay.contractId);
  const { date } = input;
  const { currency } = contract;
  if (contract.status !== "active") throw new AppError("CONFLICT");
  if (
    date > today ||
    date < dayOf(contract.startDate) ||
    input.roomId === stay.roomId
  )
    throw new AppError("INVALID_INPUT");
  // The new contract keeps the end date, so there must be days left.
  if (contract.endDate && dayOf(contract.endDate) < date)
    throw new AppError("CONFLICT");
  const room = await newRoom(tx, stay, input.roomId, date);
  if (room.currency !== currency) throw new AppError("CONFLICT");
  const { people } = await tx.roomAssignment.findUniqueOrThrow({
    where: { id },
    select: { people: true },
  });
  if (room.capacity !== null && people > room.capacity)
    throw new AppError("ROOM_TOO_SMALL");

  const issues = new Set<CheckoutIssue>();
  const { start } = periodDates(date.slice(0, 7));
  const later = await tx.invoice.count({
    where: {
      contractId: contract.id,
      status: { not: "voided" },
      period: { gt: start },
    },
  });
  if (later) issues.add("laterInvoice");
  const occupants = await tx.contractOccupant.findMany({
    where: { contractId: contract.id },
  });
  await finalReadings(
    tx,
    contract,
    { moveOutDate: date, readings: input.readings },
    issues,
  );
  await linkReadings(tx, stay.roomId, date, id);

  if (contract.renewedBy)
    await tx.contract.update({
      where: { id: contract.renewedBy.id },
      data: { status: "draft", renewedFromId: null },
    });
  await tx.contract.update({
    where: { id: contract.id },
    data: {
      status: "transferred",
      endDate: asDate(date),
      movedOutOn: asDate(date),
      checkoutKey: requestKey,
    },
  });
  await tx.contract.create({
    data: {
      id: requestKey,
      roomId: room.id,
      status: "active",
      startDate: asDate(date),
      endDate: contract.endDate,
      rent: room.rent,
      currency,
      electricityRate: contract.electricityRate,
      waterRate: contract.waterRate,
      electricityRateCurrency:
        contract.electricityRateCurrency ?? contract.currency,
      waterRateCurrency: contract.waterRateCurrency ?? contract.currency,
      dueDay: contract.dueDay,
      motorbikes: contract.motorbikes,
      cars: contract.cars,
      renewedFromId: contract.id,
      createdById: actor.userId,
      tenants: {
        create: contract.tenants.map(({ tenantId, isPrimary }) => ({
          tenantId,
          isPrimary,
        })),
      },
      fees: {
        create: contract.fees
          .filter((fee) => !fee.endsOn)
          .map(({ kind, description, amountMinor, currency }) => ({
            kind,
            description,
            amountMinor,
            currency,
            startsOn: asDate(date),
          })),
      },
    },
  });
  await moveOccupants(tx, occupants, requestKey, asDate(date), asDate(date));
  const next = await tx.roomAssignment.findUniqueOrThrow({
    where: { contractId: requestKey },
    select: { id: true },
  });
  await openReadings(tx, room.id, input, date);
  await linkReadings(tx, room.id, date, next.id);

  const bill = await finalBill(tx, actor, contract.id, date, issues);
  const { final, loaded } = bill;
  if (!issues.size) {
    const invoice = await saveFinalBill(tx, actor, bill, requestKey, today);
    if (invoice && (await loadPolicy(tx)).applyAdvance) {
      const used = await allocateAdvance(
        tx,
        invoice.id,
        contract.id,
        currency,
        final.total,
      );
      if (used === final.total)
        await tx.invoice.update({
          where: { id: invoice.id },
          data: { status: "paid" },
        });
    }
  }

  // The deposit moves along and keeps covering as many months of rent.
  const deposits = await heldDeposits(tx, contract.id);
  const held = deposits.reduce((sum, row) => sum + row.held, 0n);
  const oldRent = minorOf(contract.rent, currency);
  const newRent = minorOf(room.rent, currency);
  const difference = divideRounded(held * newRent, oldRent) - held;
  await tx.deposit.updateMany({
    where: { contractId: contract.id },
    data: { contractId: requestKey },
  });
  if (difference > 0n) {
    const deposit = await tx.deposit.create({
      data: {
        contractId: requestKey,
        amount: decimalString(difference, currency),
        currency,
        receivedAt: new Date(today + "T12:00:00+07:00"),
        method: input.method,
        createdById: actor.userId,
      },
    });
    for (const kind of ["required", "received"] as const)
      await postDeposit(tx, deposit.id, { kind, date: today }, actor.userId);
  }
  let back = difference < 0n ? -difference : 0n;
  for (const [index, deposit] of deposits.entries()) {
    const part = deposit.held < back ? deposit.held : back;
    if (part <= 0n) continue;
    await settleDepositIn(
      tx,
      actor,
      deposit.id,
      {
        type: "refunded",
        amount: decimalString(part, currency),
        date: today,
        method: input.method,
        reference: "",
        requestKey: `${requestKey}:${index}`,
      },
      today,
    );
    back -= part;
  }

  const [year, month] = date.split("-").map(Number);
  const preview: TransferPreview = {
    currency,
    issues: [...issues],
    lines: shownLines(final.lines),
    invoiceMinor: final.total.toString(),
    oldRentMinor: oldRent.toString(),
    newRentMinor: newRent.toString(),
    depositMinor: difference.toString(),
    // This month's rent was billed for the old room, so the new rent waits.
    rentFrom: loaded.invoice ? dayOf(new Date(Date.UTC(year, month, 1))) : date,
    endDate: contract.endDate ? dayOf(contract.endDate) : null,
  };
  await audit(tx, actor.userId, "assignment.transfer", next.id, {
    fromAssignmentId: id,
    fromContractId: contract.id,
    contractId: requestKey,
    fromRoomId: stay.roomId,
    roomId: room.id,
    date,
    currency,
    invoiceMinor: preview.invoiceMinor,
    depositMinor: preview.depositMinor,
    oldRentMinor: preview.oldRentMinor,
    newRentMinor: preview.newRentMinor,
  });
  if (!actor.preview)
    await logActivity(tx, {
      actorId: actor.userId,
      action: "assignment.transfer",
      propertyId: stay.propertyId,
      recordId: next.id,
      before: {
        contractId: contract.id,
        roomId: stay.roomId,
        rentMinor: preview.oldRentMinor,
      },
      after: {
        contractId: requestKey,
        roomId: room.id,
        rentMinor: preview.newRentMinor,
      },
    });
  return preview;
}

class Rollback extends Error {
  readonly preview: TransferPreview;
  constructor(preview: TransferPreview) {
    super("preview");
    this.preview = preview;
  }
}

const options = { timeout: 20000 };

const lockRooms = (tx: Tx, ids: string[]) =>
  tx.$queryRaw`SELECT id FROM rooms WHERE id = ANY(${ids}::text[]) ORDER BY id FOR UPDATE`;

export async function previewTransfer(
  db: PrismaClient,
  actor: ContractActor,
  id: string,
  input: TransferInput,
  today = localDate(),
): Promise<TransferPreview> {
  try {
    return await db.$transaction(async (tx) => {
      const stay = await findStay(tx, actor, id);
      await lockRooms(tx, [stay.roomId, input.roomId]);
      throw new Rollback(
        await run(
          tx,
          { ...actor, preview: true },
          id,
          stay,
          input,
          crypto.randomUUID(),
          today,
        ),
      );
    }, options);
  } catch (error) {
    if (error instanceof Rollback) return error.preview;
    throw error;
  }
}

export async function transferRoom(
  db: PrismaClient,
  actor: ContractActor,
  id: string,
  { expected, requestKey, ...input }: ConfirmTransferInput,
  today = localDate(),
): Promise<AssignmentResult> {
  try {
    return await db.$transaction(async (tx) => {
      const stay = await findStay(tx, actor, id);
      await lockRooms(tx, [stay.roomId, input.roomId]);
      const done = await tx.contract.findUnique({
        where: { id: requestKey },
        select: { renewedFromId: true },
      });
      if (done) {
        if (done.renewedFromId !== stay.contractId)
          throw new AppError("CONFLICT");
        return { contractId: requestKey, duplicate: true };
      }
      const result = await recordRoomStatus(
        tx,
        [stay.roomId, input.roomId],
        actor.userId,
        () => run(tx, actor, id, stay, input, requestKey, today),
      );
      if (
        result.issues.length ||
        result.invoiceMinor !== expected.invoiceMinor ||
        result.depositMinor !== expected.depositMinor
      )
        throw new AppError("CONFLICT");
      return { contractId: requestKey, duplicate: false };
    }, options);
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError("CONFLICT");
    throw error;
  }
}
