import type { PrismaClient } from "@prisma/client";
import type {
  CheckoutInput,
  ConfirmCheckoutInput,
} from "../../../shared/schemas/contract.schema.ts";
import type {
  CheckoutIssue,
  CheckoutLine,
  CheckoutPreview,
  ContractActionResult,
} from "../../../shared/types/contract.types.ts";
import { localDate } from "../../../shared/utils/date.ts";
import { nextNumber } from "../document-numbers/document-number.repository.ts";
import { recordRoomStatus } from "../../database/room-status.ts";
import { AppError } from "../../errors/app-error.ts";
import {
  calculateContract,
  divideRounded,
  fromMinor,
  occupiedDays,
  periodBounds,
  subtract,
} from "../billing/billing.calculator.ts";
import {
  allocateAdvance,
  createInvoice,
} from "../billing/billing.generator.ts";
import {
  asDate,
  dayOf,
  loadContracts,
  loadExchangeRate,
  loadPolicy,
  periodDates,
} from "../billing/billing.repository.ts";
import type {
  CalculationContext,
  ContractInput,
  Line,
} from "../billing/billing.types.ts";
import { unpaidInvoices } from "../deposits/deposit.repository.ts";
import {
  audit,
  contractActivity,
  isUniqueViolation,
  lockContract,
  minorAmount,
  type ContractActor,
  type Tx,
} from "./contract.common.ts";
import { billedMeters, unusedAdvance } from "./contract.repository.ts";
import { heldDeposits, settleHeld } from "./contract.settlement.ts";

type Actor = ContractActor & { preview?: boolean };
type Contract = Awaited<ReturnType<typeof lockContract>>;

const sum = (values: bigint[]) => values.reduce((a, b) => a + b, 0n);
const noTotals = {
  invoiceMinor: "0",
  advanceMinor: "0",
  appliedMinor: "0",
  refundedMinor: "0",
  forfeitedMinor: "0",
  debtMinor: "0",
};

// Stores the reading taken at move-out for each meter that is billed.
export async function finalReadings(
  tx: Tx,
  contract: Contract,
  input: Pick<CheckoutInput, "moveOutDate" | "readings">,
  issues: Set<CheckoutIssue>,
) {
  const meters = await billedMeters(tx, contract.id, input.moveOutDate);
  const known = new Set(meters.map((meter) => meter.id));
  if (input.readings.some((row) => !known.has(row.meterId)))
    throw new AppError("INVALID_INPUT");
  for (const meter of meters) {
    const value = input.readings.find((row) => row.meterId === meter.id)?.value;
    const same = meter.date === input.moveOutDate;
    if (!value) {
      if (!same) issues.add("missingReading");
      continue;
    }
    if (meter.value !== null) {
      const difference = subtract(value, meter.value).units;
      if (same && difference === 0n) continue;
      // Below the last reading, or older than it.
      if (same || difference < 0n || meter.date! > input.moveOutDate)
        throw new AppError("INVALID_INPUT");
    }
    await tx.meterReading.create({
      data: {
        meterId: meter.id,
        readingDate: asDate(input.moveOutDate),
        value,
      },
    });
  }
}

const rentLine = (
  amountMinor: bigint,
  contract: ContractInput,
  days: number,
): Line => ({
  kind: "rent",
  description: "rent",
  quantity: "1",
  unitPrice: fromMinor(amountMinor, contract.currency),
  sourceMinor: amountMinor,
  sourceCurrency: contract.currency,
  amountMinor,
  snapshot: { days },
});

// The month already has an invoice: bill only what came after it. That is
// usage since then and new charges. Rent already billed is not given back.
async function difference(
  tx: Tx,
  contract: ContractInput,
  invoiceId: string,
  moveOutDate: string,
  context: CalculationContext,
) {
  const billed = await tx.invoice.findUniqueOrThrow({
    where: { id: invoiceId },
    include: { items: { where: { kind: "rent" } } },
  });
  const open = await tx.tenantCharge.findMany({
    where: {
      id: { in: contract.charges.map((charge) => charge.id) },
      invoiceId: null,
    },
    select: { id: true },
  });
  const openIds = new Set(open.map((row) => row.id));
  const since = async (utility: "electricity" | "water") => {
    const meters = [];
    for (const meter of contract[utility].meters) {
      const [last, before] = await Promise.all(
        [{ gt: billed.createdAt }, { lte: billed.createdAt }].map((createdAt) =>
          tx.meterReading.findFirst({
            where: {
              meterId: meter.meterId,
              createdAt,
              readingDate: { lte: asDate(moveOutDate) },
            },
            orderBy: { readingDate: "desc" },
          }),
        ),
      );
      if (last)
        meters.push({
          ...meter,
          previous: before?.value.toString() ?? null,
          current: last.value.toString(),
        });
    }
    // A charge by person or room is already on the month's invoice.
    return { ...contract[utility], flat: undefined, meters };
  };
  const extra: ContractInput = {
    ...contract,
    invoice: null,
    fees: [],
    charges: contract.charges.filter((charge) => openIds.has(charge.id)),
    electricity: await since("electricity"),
    water: await since("water"),
  };
  const result = calculateContract(extra, context);
  const lines = result.lines.filter((line) => line.kind !== "rent");
  let total = sum(lines.map((line) => line.amountMinor));

  const rent = sum(billed.items.map((item) => item.amountMinor));
  const paid = (billed.items[0]?.snapshot ?? {}) as {
    days?: number;
    periodDays?: number;
    proration?: string;
  };
  const used = occupiedDays(context.period, contract.startDate, moveOutDate);
  const paidDays = paid.days ?? periodBounds(context.period).days;
  if (used > paidDays && paid.proration === "daily") {
    const more = divideRounded(
      rent * BigInt(used - paidDays),
      BigInt(paidDays),
    );
    lines.unshift(rentLine(more, contract, used - paidDays));
    total += more;
  }
  return { result, input: extra, lines, total };
}

// What the last month still owes, once the contract has its last day.
export async function finalBill(
  tx: Tx,
  actor: Actor,
  id: string,
  lastDay: string,
  issues: Set<CheckoutIssue>,
) {
  const period = lastDay.slice(0, 7);
  const policy = await loadPolicy(tx);
  const context: CalculationContext = {
    period,
    exchangeRate: await loadExchangeRate(tx, period),
    // The last month is always charged by the day.
    policy: { ...policy, proration: "daily" },
  };
  const [loaded] = await loadContracts(tx, actor.propertyIds, period, [id]);
  if (!loaded) throw new AppError("CONFLICT");
  const final = loaded.invoice
    ? await difference(tx, loaded, loaded.invoice.id, lastDay, context)
    : (() => {
        const result = calculateContract(loaded, context);
        return {
          result,
          input: loaded,
          lines: result.lines,
          total: result.totalMinor,
        };
      })();
  for (const issue of final.result.issues) {
    if (issue === "noTenant") throw new AppError("CONFLICT");
    if (issue === "missingReading") issues.add(issue);
    else if (issue === "negativeConsumption")
      throw new AppError("INVALID_INPUT");
    else issues.add(issue);
  }
  return { final, loaded, context };
}

export function invoiceActivity(
  tx: Tx,
  actorId: string | null,
  contract: Pick<ContractInput, "id" | "reference" | "propertyId" | "currency">,
  invoice: { id: string; number: string; totalMinor: bigint },
) {
  const { id, reference: number, propertyId, currency } = contract;
  return contractActivity(
    tx,
    actorId,
    { id, number, room: { floor: { propertyId } } },
    "invoice.create",
    {
      recordId: invoice.id,
      messageValues: {
        invoiceNumber: invoice.number,
        amountMinor: invoice.totalMinor,
        currency,
      },
      after: { totalMinor: invoice.totalMinor, currency },
    },
  );
}

// Issues the final invoice. Nothing owed makes no invoice. A preview does not
// use up an invoice number.
export async function saveFinalBill(
  tx: Tx,
  actor: Actor,
  { final, loaded, context }: Awaited<ReturnType<typeof finalBill>>,
  requestKey: string,
  today: string,
) {
  if (final.total <= 0n) return null;
  const number = actor.preview
    ? "PREVIEW-" + requestKey
    : (
        await nextNumber(
          tx,
          "invoice",
          loaded.id,
          context.period.replace("-", ""),
        )
      ).number;
  const invoice = await createInvoice(
    tx,
    { actorId: actor.userId, today, context },
    final.input,
    {
      lines: final.lines.filter((line) => line.amountMinor !== 0n),
      totalMinor: final.total,
      kind: "final",
      number,
    },
  );
  if (!actor.preview)
    await invoiceActivity(tx, actor.userId, loaded, {
      id: invoice.id,
      number,
      totalMinor: final.total,
    });
  return invoice;
}

export const shownLines = (lines: Line[]): CheckoutLine[] =>
  lines
    .filter((line) => line.amountMinor !== 0n)
    .map((line) => ({
      kind: line.kind,
      description: line.description,
      quantity: line.quantity,
      amountMinor: line.amountMinor.toString(),
    }));

// Every step of a checkout, in the caller's transaction. The preview runs the
// same steps and rolls back, so what it shows is what will be saved.
async function run(
  tx: Tx,
  actor: Actor,
  contract: Contract,
  input: CheckoutInput,
  requestKey: string,
  today: string,
): Promise<CheckoutPreview> {
  const { id, currency } = contract;
  const { moveOutDate } = input;
  const startDate = dayOf(contract.startDate);
  if (moveOutDate > today || moveOutDate < startDate)
    throw new AppError("INVALID_INPUT");
  const period = moveOutDate.slice(0, 7);
  const start = periodDates(period).start;
  const issues = new Set<CheckoutIssue>();

  // Deposits before invoices, the order every other settlement uses.
  const held = sum((await heldDeposits(tx, id)).map((row) => row.held));
  const invoices = await tx.invoice.findMany({
    where: { contractId: id, status: { not: "voided" } },
    select: { period: true },
  });
  const billed = new Set(
    invoices.flatMap((row) =>
      row.period ? [dayOf(row.period).slice(0, 7)] : [],
    ),
  );
  if (invoices.some((row) => row.period && row.period > start))
    issues.add("laterInvoice");

  await finalReadings(tx, contract, input, issues);
  for (const charge of input.charges) {
    const amountMinor = minorAmount(charge.amount, currency);
    await tx.tenantCharge.create({
      data: {
        contractId: id,
        period: start,
        description: charge.description,
        amountMinor,
        currency,
        approvedAt: new Date(),
        approvedById: actor.userId,
      },
    });
  }

  const renewal =
    contract.renewedBy?.status === "scheduled" ? contract.renewedBy : null;
  if (renewal)
    await tx.contract.update({
      where: { id: renewal.id },
      data: { status: "draft" },
    });
  await tx.contract.update({
    where: { id },
    data: {
      status: "terminated",
      endDate: asDate(moveOutDate),
      movedOutOn: asDate(moveOutDate),
      checkoutKey: requestKey,
    },
  });
  // The trigger has closed the assignment. Add what was found in the room.
  const stay = await tx.roomAssignment.findUnique({
    where: { contractId: id },
    select: { id: true },
  });
  if (stay) {
    await tx.roomAssignment.update({
      where: { id: stay.id },
      data: { notes: input.notes || null },
    });
    await tx.meterReading.updateMany({
      where: {
        meter: { roomId: contract.roomId },
        readingDate: asDate(moveOutDate),
      },
      data: { assignmentId: stay.id },
    });
  }
  if (input.roomAfter === "maintenance")
    await tx.room.update({
      where: { id: contract.roomId },
      data: { maintenance: true },
    });
  await tx.$executeRaw`
 UPDATE contract_occupants SET moved_out_on = GREATEST(stay_from, ${moveOutDate}::date), updated_at = now()
 WHERE contract_id = ${id} AND moved_out_on IS NULL`;

  const bill = await finalBill(tx, actor, id, moveOutDate, issues);
  const { final, loaded } = bill;

  const unbilledMonths: string[] = [];
  const cursor = new Date(start);
  for (let back = 0; back < 12; back++) {
    cursor.setUTCMonth(cursor.getUTCMonth() - 1);
    const month = dayOf(cursor).slice(0, 7);
    if (month < startDate.slice(0, 7)) break;
    if (!billed.has(month)) unbilledMonths.unshift(month);
  }

  const preview: CheckoutPreview = {
    currency,
    issues: [...issues],
    lines: shownLines(final.lines),
    billedMonth: loaded.invoice?.number ?? null,
    unbilledMonths,
    owedMinor: "0",
    heldMinor: held.toString(),
    creditMinor: "0",
    cancelsRenewal: renewal?.number ?? null,
    totals: { ...noTotals, invoiceMinor: final.total.toString() },
    sample: false,
  };
  if (issues.size) return preview;

  await saveFinalBill(tx, actor, bill, requestKey, today);

  // ------------------------------------------- advance, then the deposit
  await tx.$queryRaw`
 SELECT id FROM invoices WHERE contract_id = ${id} AND status = 'issued' ORDER BY due_date, id FOR UPDATE`;
  const unpaid = await unpaidInvoices(tx, id, currency);
  preview.owedMinor = sum(unpaid.map((row) => BigInt(row.dueMinor))).toString();
  let advance = 0n;
  for (const invoice of unpaid) {
    const due = BigInt(invoice.dueMinor);
    const used = await allocateAdvance(tx, invoice.id, id, currency, due);
    if (used === due)
      await tx.invoice.update({
        where: { id: invoice.id },
        data: { status: "paid" },
      });
    advance += used;
  }
  const split =
    held > 0n && input.settlement
      ? await settleHeld(
          tx,
          actor,
          id,
          currency,
          input.settlement,
          requestKey,
          today,
        )
      : { applied: 0n, refunded: 0n, forfeited: 0n };
  const debt = sum(
    (await unpaidInvoices(tx, id, currency)).map((row) => BigInt(row.dueMinor)),
  );
  preview.creditMinor = (await unusedAdvance(tx, id, currency)).toString();
  preview.totals = {
    invoiceMinor: final.total.toString(),
    advanceMinor: advance.toString(),
    appliedMinor: split.applied.toString(),
    refundedMinor: split.refunded.toString(),
    forfeitedMinor: split.forfeited.toString(),
    debtMinor: debt.toString(),
  };
  await audit(tx, actor.userId, "contract.checkout", id, {
    moveOutDate,
    agreedEndDate: contract.endDate ? dayOf(contract.endDate) : null,
    currency,
    assignmentId: stay?.id ?? null,
    roomAfter: input.roomAfter ?? "available",
    ...preview.totals,
  });
  return preview;
}

class Rollback extends Error {
  readonly preview: CheckoutPreview;
  constructor(preview: CheckoutPreview) {
    super("preview");
    this.preview = preview;
  }
}

const options = { timeout: 20000 };

// Works out the final bill and settlement without saving anything.
export async function previewCheckout(
  db: PrismaClient,
  actor: ContractActor,
  id: string,
  input: CheckoutInput,
  today = localDate(),
): Promise<CheckoutPreview> {
  try {
    return await db.$transaction(async (tx) => {
      const contract = await lockContract(tx, actor, id);
      if (contract.status !== "active") throw new AppError("CONFLICT");
      throw new Rollback(
        await run(
          tx,
          { ...actor, preview: true },
          contract,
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

// Ends the contract. The bill, payments, settlement and stays are saved
// together or not at all, and only when they match what was confirmed.
export async function checkout(
  db: PrismaClient,
  actor: ContractActor,
  id: string,
  { expected, requestKey, ...input }: ConfirmCheckoutInput,
  today = localDate(),
): Promise<ContractActionResult> {
  try {
    return await db.$transaction(async (tx) => {
      const contract = await lockContract(tx, actor, id);
      if (contract.checkoutKey === requestKey)
        return { id, duplicate: true, sample: false };
      if (contract.status !== "active") throw new AppError("CONFLICT");
      const result = await recordRoomStatus(
        tx,
        [contract.roomId],
        actor.userId,
        () => run(tx, actor, contract, input, requestKey, today),
      );
      if (!input.settlement && result.heldMinor !== "0")
        throw new AppError("INVALID_INPUT");
      const changed = Object.entries(result.totals).some(
        ([key, value]) => expected[key as keyof typeof expected] !== value,
      );
      if (result.issues.length || changed) throw new AppError("CONFLICT");
      await contractActivity(tx, actor.userId, contract, "contract.checkout", {
        before: { status: contract.status, endDate: contract.endDate },
        after: { status: "terminated", endDate: asDate(input.moveOutDate) },
      });
      const renewal = contract.renewedBy;
      if (renewal?.status === "scheduled")
        await contractActivity(
          tx,
          actor.userId,
          { ...renewal, room: contract.room },
          "contract.update",
          {
            before: { status: renewal.status },
            after: { status: "draft" },
          },
        );
      return { id, duplicate: false, sample: false };
    }, options);
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError("CONFLICT");
    throw error;
  }
}
