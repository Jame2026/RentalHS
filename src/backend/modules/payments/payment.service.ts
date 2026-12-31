import { Prisma, type PrismaClient } from "@prisma/client";
import type {
  RecordPaymentPayload,
  VoidPaymentPayload,
} from "../../../shared/schemas/payment.schema.ts";
import type {
  PaymentDetail,
  RecordPaymentOutcome,
  ReferenceDuplicateWarning,
} from "../../../shared/types/payment.types.ts";
import { localDate } from "../../../shared/utils/date.ts";
import { AppError } from "../../errors/app-error.ts";
import { logActivity } from "../audit-logs/activity.service.ts";
import { nextNumber } from "../document-numbers/document-number.repository.ts";
import { queuePaymentReceivedNotification } from "../notifications/notification.events.ts";
import { postPayment, postReversal } from "../tenant-ledger/tenant-ledger.posting.ts";
import {
  computeDisplayMethod,
  convertKhrToUsdCents,
  decimalToUsdCents,
  formatUsd,
  parseKhrRiel,
  parseUsdCents,
} from "./payment.calculator.ts";
import {
  findDuplicateReferences,
  getCurrentExchangeRate,
  getPaymentDetail,
} from "./payment.repository.ts";

export class PaymentError extends Error {
  readonly code: "FORBIDDEN" | "NOT_FOUND" | "INVALID_INPUT" | "CONFLICT";
  readonly details?: Record<string, unknown>;

  constructor(
    code: "FORBIDDEN" | "NOT_FOUND" | "INVALID_INPUT" | "CONFLICT",
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

export type PaymentActor = {
  userId: string;
  propertyIds: readonly string[];
  voidPropertyIds: readonly string[];
  // Where the actor may also take money into a security deposit.
  depositPropertyIds: readonly string[];
  organizationIds: readonly string[];
};

function isUniqueViolation(error: unknown, field?: string): boolean {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== "P2002"
  ) {
    return false;
  }
  if (!field) return true;
  const target = error.meta?.target;
  return Array.isArray(target)
    ? target.includes(field)
    : String(target ?? "").includes(field);
}

function paidTimestamp(paidDate: string): Date {
  const today = localDate();
  if (paidDate === today) return new Date();
  return new Date(`${paidDate}T12:00:00+07:00`);
}

async function computeInvoiceOwedUsdCents(
  tx: Prisma.TransactionClient,
  invoiceId: string,
  fallbackRate: string | null,
): Promise<{
  id: string;
  number: string;
  status: string;
  contractId: string;
  propertyId: string;
  owedCents: bigint;
  currency: "USD" | "KHR";
}> {
  const invoice = await tx.invoice.findUniqueOrThrow({
    where: { id: invoiceId },
    select: {
      id: true,
      number: true,
      status: true,
      currency: true,
      totalMinor: true,
      exchangeRate: true,
      contractId: true,
      contract: { select: { room: { select: { floor: { select: { propertyId: true } } } } } },
      allocations: {
        where: { payment: { status: "paid" } },
        select: { amount: true },
      },
    },
  });
  const paidCents = invoice.allocations.reduce(
    (sum, a) => sum + decimalToUsdCents(a.amount),
    0n,
  );
  let totalUsdCents: bigint;
  if (invoice.currency === "USD") {
    totalUsdCents = invoice.totalMinor;
  } else {
    const rate = invoice.exchangeRate?.toString() ?? fallbackRate;
    if (!rate) throw new PaymentError("CONFLICT", "Missing exchange rate for KHR invoice");
    totalUsdCents = convertKhrToUsdCents(invoice.totalMinor, rate);
  }
  return {
    id: invoice.id,
    number: invoice.number,
    status: invoice.status,
    contractId: invoice.contractId,
    propertyId: invoice.contract.room.floor.propertyId,
    owedCents: totalUsdCents - paidCents,
    currency: invoice.currency,
  };
}

async function computeDepositOwedUsdCents(
  tx: Prisma.TransactionClient,
  depositId: string,
  fallbackRate: string | null,
): Promise<{
  id: string;
  contractId: string;
  propertyId: string;
  owedCents: bigint;
  currency: "USD" | "KHR";
}> {
  const deposit = await tx.deposit.findUniqueOrThrow({
    where: { id: depositId },
    select: {
      id: true,
      amount: true,
      currency: true,
      contractId: true,
      contract: { select: { room: { select: { floor: { select: { propertyId: true } } } } } },
      allocations: {
        where: { useType: "security_deposit", payment: { status: "paid" } },
        select: { amount: true },
      },
      transactions: {
        select: { type: true, amountMinor: true, reversalOfId: true },
      },
    },
  });
  const targetCents =
    deposit.currency === "USD"
      ? decimalToUsdCents(deposit.amount)
      : fallbackRate
        ? convertKhrToUsdCents(BigInt(deposit.amount.toFixed(0)), fallbackRate)
        : 0n;
  const paidCents = deposit.allocations.reduce(
    (sum, a) => sum + decimalToUsdCents(a.amount),
    0n,
  );
  const voidedCents = deposit.transactions.reduce((sum, txRow) => {
    if (txRow.type !== "voided") return sum;
    const amt =
      deposit.currency === "USD"
        ? txRow.amountMinor
        : fallbackRate
          ? convertKhrToUsdCents(txRow.amountMinor, fallbackRate)
          : 0n;
    return sum + (txRow.reversalOfId ? -amt : amt);
  }, 0n);
  return {
    id: deposit.id,
    contractId: deposit.contractId,
    propertyId: deposit.contract.room.floor.propertyId,
    owedCents: targetCents - paidCents - voidedCents,
    currency: deposit.currency,
  };
}

/**
 * Single server entry point for recording a payment from any payment form.
 * Performs permission check, idempotency check, row locking, exact decimal
 * calculations, receipt generation, ledger posting, activity logging, and
 * non-blocking post-commit notification.
 */
export async function recordPayment(
  db: PrismaClient,
  actor: PaymentActor,
  payload: RecordPaymentPayload,
): Promise<RecordPaymentOutcome> {
  if (!actor.propertyIds.length) {
    throw new PaymentError("FORBIDDEN", "No permission to record payments");
  }

  // Idempotency fast path
  const existing = await db.payment.findUnique({
    where: { requestKey: payload.requestKey },
    select: { id: true },
  });
  if (existing) {
    const detail = await getPaymentDetail(
      db,
      actor.propertyIds,
      actor.organizationIds,
      existing.id,
      actor.voidPropertyIds.length > 0,
    );
    if (!detail) throw new PaymentError("FORBIDDEN", "Payment is outside your access");
    return { payment: detail, duplicate: true, warnings: [] };
  }

  const paidDate = payload.paidDate ?? localDate();
  if (paidDate > localDate()) {
    throw new PaymentError("INVALID_INPUT", "Payment date cannot be in the future");
  }

  // Duplicate reference warnings (non-blocking)
  const warnings: ReferenceDuplicateWarning[] = await findDuplicateReferences(
    db,
    actor.propertyIds,
    payload.methods,
  );

  let createdPaymentId: string;
  try {
    createdPaymentId = await db.$transaction(async (tx) => {
      // Resolve contract & property scope for tenant
      const contract = await tx.contract.findFirst({
        where: {
          ...(payload.contractId ? { id: payload.contractId } : {}),
          tenants: { some: { tenantId: payload.tenantId } },
          room: { floor: { propertyId: { in: [...actor.propertyIds] } } },
        },
        orderBy: [{ status: "asc" }, { startDate: "desc" }],
        select: {
          id: true,
          room: {
            select: {
              floor: {
                select: {
                  propertyId: true,
                  property: { select: { organizationId: true } },
                },
              },
            },
          },
        },
      });
      if (!contract) {
        throw new PaymentError("NOT_FOUND", "Tenant or contract not found in your properties");
      }
      const propertyId = contract.room.floor.propertyId;
      const orgId = contract.room.floor.property.organizationId;

      // Read current exchange rate snapshot
      const { rate: currentRate } = await getCurrentExchangeRate(
        tx,
        orgId ? [orgId] : actor.organizationIds,
        paidDate,
      );
      const hasKhr = payload.methods.some((m) => m.currency === "KHR");
      if (hasKhr && !currentRate) {
        throw new PaymentError("CONFLICT", "No exchange rate is configured");
      }

      // Compute exact method lines in USD cents
      const computedMethods = payload.methods.map((line) => {
        if (line.currency === "USD") {
          const cents = parseUsdCents(line.amount);
          if (cents <= 0n) {
            throw new PaymentError("INVALID_INPUT", "Payment amount must be greater than zero");
          }
          return {
            method: line.method,
            currency: "USD" as const,
            amountText: formatUsd(cents),
            amountUsdCents: cents,
            referenceNo: line.referenceNo?.trim() || null,
          };
        }
        const riels = parseKhrRiel(line.amount);
        if (riels <= 0n) {
          throw new PaymentError("INVALID_INPUT", "Payment amount must be greater than zero");
        }
        const usdCents = convertKhrToUsdCents(riels, currentRate!);
        if (usdCents <= 0n) {
          throw new PaymentError("INVALID_INPUT", "Converted USD amount must be greater than zero");
        }
        return {
          method: line.method,
          currency: "KHR" as const,
          amountText: riels.toString(),
          amountUsdCents: usdCents,
          referenceNo: line.referenceNo?.trim() || null,
        };
      });

      const totalUsdCents = computedMethods.reduce(
        (sum, m) => sum + m.amountUsdCents,
        0n,
      );
      if (totalUsdCents <= 0n) {
        throw new PaymentError("INVALID_INPUT", "Total payment must be greater than zero");
      }

      // Validate allocation targets & deduplicate
      const invoiceAllocIds = [
        ...new Set(
          payload.allocations
            .filter((a) => a.useType === "invoice")
            .map((a) => a.targetId),
        ),
      ].sort();
      const depositAllocIds = [
        ...new Set(
          payload.allocations
            .filter((a) => a.useType === "security_deposit")
            .map((a) => a.targetId),
        ),
      ].sort();

      // Lock affected invoices & deposits in deterministic order to prevent races
      if (invoiceAllocIds.length) {
        const lockedInv = await tx.$queryRaw<{ id: string }[]>`
          SELECT i.id
          FROM invoices i
          JOIN contracts c ON c.id = i.contract_id
          JOIN rooms r ON r.id = c.room_id
          JOIN floors f ON f.id = r.floor_id
          WHERE i.id = ANY(${invoiceAllocIds}::text[])
            AND f.property_id = ANY(${[...actor.propertyIds]}::text[])
          ORDER BY i.id
          FOR UPDATE OF i
        `;
        if (lockedInv.length !== invoiceAllocIds.length) {
          throw new PaymentError("NOT_FOUND", "One or more invoices were not found");
        }
      }
      if (depositAllocIds.length && !actor.depositPropertyIds.length) {
        throw new PaymentError(
          "FORBIDDEN",
          "You cannot record security deposit payments",
        );
      }
      if (depositAllocIds.length) {
        const lockedDep = await tx.$queryRaw<{ id: string }[]>`
          SELECT d.id
          FROM deposits d
          JOIN contracts c ON c.id = d.contract_id
          JOIN rooms r ON r.id = c.room_id
          JOIN floors f ON f.id = r.floor_id
          WHERE d.id = ANY(${depositAllocIds}::text[])
            AND f.property_id = ANY(${[...actor.depositPropertyIds]}::text[])
          ORDER BY d.id
          FOR UPDATE OF d
        `;
        if (lockedDep.length !== depositAllocIds.length) {
          throw new PaymentError("NOT_FOUND", "One or more security deposits were not found");
        }
      }

      // Re-read fresh balances after acquiring locks
      const invoiceBalances = new Map<
        string,
        Awaited<ReturnType<typeof computeInvoiceOwedUsdCents>>
      >();
      for (const id of invoiceAllocIds) {
        invoiceBalances.set(id, await computeInvoiceOwedUsdCents(tx, id, currentRate));
      }
      const depositBalances = new Map<
        string,
        Awaited<ReturnType<typeof computeDepositOwedUsdCents>>
      >();
      for (const id of depositAllocIds) {
        depositBalances.set(id, await computeDepositOwedUsdCents(tx, id, currentRate));
      }

      // Check stale balances & validate requested allocations
      const staleItems: { targetId: string; useType: string; newBalanceUsd: string }[] = [];
      let allocatedCents = 0n;
      const finalAllocations: {
        useType: "invoice" | "security_deposit";
        invoiceId: string | null;
        depositId: string | null;
        amountCents: bigint;
        newInvoicePaid?: boolean;
      }[] = [];

      // Group requested lines by (useType, targetId) so duplicate lines cannot bypass caps
      const grouped = new Map<
        string,
        {
          useType: "invoice" | "security_deposit";
          targetId: string;
          amountCents: bigint;
          expectedCents?: bigint;
        }
      >();
      for (const line of payload.allocations) {
        const cents = parseUsdCents(line.amountUsd);
        if (cents <= 0n) continue;
        const key = `${line.useType}:${line.targetId}`;
        const prev = grouped.get(key);
        const expected = line.expectedBalanceUsd
          ? parseUsdCents(line.expectedBalanceUsd)
          : undefined;
        grouped.set(key, {
          useType: line.useType,
          targetId: line.targetId,
          amountCents: (prev?.amountCents ?? 0n) + cents,
          expectedCents: prev?.expectedCents ?? expected,
        });
      }

      for (const entry of grouped.values()) {
        if (entry.useType === "invoice") {
          const info = invoiceBalances.get(entry.targetId);
          if (!info || info.status !== "issued") {
            staleItems.push({
              targetId: entry.targetId,
              useType: "invoice",
              newBalanceUsd: formatUsd(info && info.owedCents > 0n ? info.owedCents : 0n),
            });
            continue;
          }
          if (entry.expectedCents !== undefined && info.owedCents !== entry.expectedCents) {
            staleItems.push({
              targetId: entry.targetId,
              useType: "invoice",
              newBalanceUsd: formatUsd(info.owedCents > 0n ? info.owedCents : 0n),
            });
            continue;
          }
          if (entry.amountCents > info.owedCents) {
            throw new PaymentError(
              "INVALID_INPUT",
              `Split for ${info.number} exceeds amount owed ($${formatUsd(info.owedCents)})`,
              { targetId: info.id, owedUsd: formatUsd(info.owedCents) },
            );
          }
          finalAllocations.push({
            useType: "invoice",
            invoiceId: info.id,
            depositId: null,
            amountCents: entry.amountCents,
            newInvoicePaid: info.owedCents === entry.amountCents,
          });
        } else {
          const info = depositBalances.get(entry.targetId);
          if (!info || info.owedCents <= 0n) {
            staleItems.push({
              targetId: entry.targetId,
              useType: "security_deposit",
              newBalanceUsd: "0.00",
            });
            continue;
          }
          if (entry.expectedCents !== undefined && info.owedCents !== entry.expectedCents) {
            staleItems.push({
              targetId: entry.targetId,
              useType: "security_deposit",
              newBalanceUsd: formatUsd(info.owedCents),
            });
            continue;
          }
          if (entry.amountCents > info.owedCents) {
            throw new PaymentError(
              "INVALID_INPUT",
              `Split for security deposit exceeds amount owed ($${formatUsd(info.owedCents)})`,
              { targetId: info.id, owedUsd: formatUsd(info.owedCents) },
            );
          }
          finalAllocations.push({
            useType: "security_deposit",
            invoiceId: null,
            depositId: info.id,
            amountCents: entry.amountCents,
          });
        }
        allocatedCents += entry.amountCents;
      }

      if (staleItems.length) {
        throw new PaymentError(
          "CONFLICT",
          "One or more balances changed while the form was open. Please check the split again.",
          { staleItems },
        );
      }

      if (allocatedCents > totalUsdCents) {
        throw new PaymentError(
          "INVALID_INPUT",
          "Allocated amount cannot exceed the total money received",
        );
      }

      const advanceCents = totalUsdCents - allocatedCents;

      // Generate sequential payment & receipt numbers
      const year = paidDate.slice(0, 4);
      const { organizationId: numOrgId, number: paymentNumber } = await nextNumber(
        tx,
        "payment",
        contract.id,
        year,
      );
      const { number: receiptNumber } = await nextNumber(
        tx,
        "receipt",
        contract.id,
        year,
      );

      const { displayMethod } = computeDisplayMethod(
        computedMethods.map((m) => m.method),
      );
      const primaryMethod =
        displayMethod === "mixed" ? "other" : computedMethods[0].method;
      const firstRef =
        computedMethods.find((m) => m.referenceNo)?.referenceNo ?? null;

      const allKhr = computedMethods.every((m) => m.currency === "KHR");
      const totalKhrRiel = allKhr
        ? computedMethods.reduce((sum, m) => sum + BigInt(m.amountText), 0n)
        : 0n;

      const payment = await tx.payment.create({
        data: {
          tenantId: payload.tenantId,
          contractId: contract.id,
          organizationId: numOrgId,
          number: paymentNumber,
          amount: formatUsd(totalUsdCents),
          currency: "USD",
          status: "paid",
          method: primaryMethod as never,
          reference: firstRef,
          notes: payload.note?.trim() || null,
          requestKey: payload.requestKey,
          recordedById: actor.userId,
          paidAt: paidTimestamp(paidDate),
          ...(allKhr && currentRate && totalKhrRiel > 0n
            ? {
                receivedMinor: totalKhrRiel,
                receivedCurrency: "KHR" as const,
                exchangeRate: currentRate,
              }
            : {}),
        },
      });

      // Save methods
      await tx.paymentMethodLine.createMany({
        data: computedMethods.map((m) => ({
          paymentId: payment.id,
          method: m.method as never,
          currency: m.currency,
          amount: m.amountText,
          amountUsd: formatUsd(m.amountUsdCents),
          referenceNo: m.referenceNo,
        })),
      });

      // Save allocations (invoice, security deposit, and leftover advance)
      for (const alloc of finalAllocations) {
        await tx.paymentAllocation.create({
          data: {
            paymentId: payment.id,
            useType: alloc.useType,
            invoiceId: alloc.invoiceId,
            depositId: alloc.depositId,
            amount: formatUsd(alloc.amountCents),
          },
        });
        if (alloc.invoiceId && alloc.newInvoicePaid) {
          await tx.invoice.update({
            where: { id: alloc.invoiceId },
            data: { status: "paid" },
          });
        }
      }
      if (advanceCents > 0n) {
        await tx.paymentAllocation.create({
          data: {
            paymentId: payment.id,
            useType: "advance_payment",
            amount: formatUsd(advanceCents),
          },
        });
      }

      // Issue unique receipt
      await tx.receipt.create({
        data: {
          paymentId: payment.id,
          organizationId: numOrgId,
          number: receiptNumber,
        },
      });

      // Post ledger entries (if invoice/advance payment)
      await postPayment(tx, payment.id, actor.userId, contract.id);

      // Activity log
      await logActivity(tx, {
        actorId: actor.userId,
        action: "payment.create",
        propertyId,
        organizationId: numOrgId,
        recordId: payment.id,
        after: {
          amount: formatUsd(totalUsdCents),
          currency: "USD",
          method: displayMethod,
          status: "paid",
          exchangeRate: currentRate,
          advanceUsd: formatUsd(advanceCents),
        },
        messageValues: {
          paymentNumber,
          receiptNumber,
          currency: "USD",
          amountMinor: totalUsdCents,
        },
      });

      return payment.id;
    });
  } catch (error) {
    if (isUniqueViolation(error, "request_key")) {
      const winner = await db.payment.findUnique({
        where: { requestKey: payload.requestKey },
        select: { id: true },
      });
      if (winner) {
        const detail = await getPaymentDetail(
          db,
          actor.propertyIds,
          actor.organizationIds,
          winner.id,
          actor.voidPropertyIds.length > 0,
        );
        if (detail) return { payment: detail, duplicate: true, warnings: [] };
      }
    }
    throw error;
  }

  // Post-commit non-blocking notification hook
  await queuePaymentReceivedNotification(db, createdPaymentId);

  const detail = await getPaymentDetail(
    db,
    actor.propertyIds,
    actor.organizationIds,
    createdPaymentId,
    actor.voidPropertyIds.length > 0,
  );
  if (!detail) throw new AppError("INTERNAL");
  return { payment: detail, duplicate: false, warnings };
}

/**
 * Voids a confirmed payment without deleting it or reusing its receipt number.
 * Blocks voiding if any advance payment created by this payment was already
 * consumed by a non-voided invoice.
 */
export async function voidPayment(
  db: PrismaClient,
  actor: PaymentActor,
  paymentId: string,
  payload: VoidPaymentPayload,
): Promise<PaymentDetail> {
  if (!actor.voidPropertyIds.length) {
    throw new PaymentError("FORBIDDEN", "You do not have permission to void payments");
  }
  const reason = payload.reason.trim();
  if (reason.length < 2) {
    throw new PaymentError("INVALID_INPUT", "Void reason is required");
  }

  await db.$transaction(async (tx) => {
    const [locked] = await tx.$queryRaw<{ id: string }[]>`
      SELECT p.id FROM payments p WHERE p.id = ${paymentId} FOR UPDATE OF p
    `;
    if (!locked) throw new PaymentError("NOT_FOUND", "Payment not found");

    const payment = await tx.payment.findUniqueOrThrow({
      where: { id: paymentId },
      include: {
        receipt: { select: { number: true } },
        contract: {
          select: {
            room: { select: { floor: { select: { propertyId: true } } } },
          },
        },
        tenant: {
          select: {
            propertyId: true,
            contracts: {
              orderBy: { contract: { startDate: "desc" } },
              take: 1,
              select: {
                contract: {
                  select: {
                    room: { select: { floor: { select: { propertyId: true } } } },
                  },
                },
              },
            },
          },
        },
        allocations: {
          include: {
            invoice: { select: { id: true, number: true, status: true } },
            applications: {
              where: { invoice: { status: { not: "voided" } } },
              include: { invoice: { select: { id: true, number: true } } },
            },
          },
        },
        ledger: { select: { id: true, reversedBy: { select: { id: true } } } },
      },
    });

    const propertyId =
      payment.contract?.room.floor.propertyId ??
      payment.tenant.contracts[0]?.contract.room.floor.propertyId ??
      payment.tenant.propertyId;
    if (!propertyId || !actor.voidPropertyIds.includes(propertyId)) {
      throw new PaymentError("FORBIDDEN", "You do not have permission to void this payment");
    }
    if (payment.status === "voided") {
      throw new PaymentError("CONFLICT", "Payment is already voided");
    }

    // Block void if any advance payment created here was already consumed on another invoice
    const blockingInvoices = new Map<string, string>();
    for (const alloc of payment.allocations) {
      if (alloc.useType === "advance_payment") {
        for (const app of alloc.applications) {
          if (app.invoice) {
            blockingInvoices.set(app.invoice.id, app.invoice.number);
          }
        }
      }
    }
    if (blockingInvoices.size > 0) {
      const list = [...blockingInvoices.entries()].map(
        ([invoiceId, invoiceNumber]) => ({ invoiceId, invoiceNumber }),
      );
      throw new PaymentError(
        "CONFLICT",
        `Cannot void: advance payment already used on ${list.map((i) => i.invoiceNumber).join(", ")}`,
        { blockingInvoices: list },
      );
    }

    const now = new Date();
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: "voided",
        voidReason: reason,
        voidedById: actor.userId,
        voidedAt: now,
      },
    });

    // Lock and restore any affected invoices that are currently marked paid
    const invoiceIds = [
      ...new Set(
        payment.allocations
          .filter((a) => a.invoiceId !== null)
          .map((a) => a.invoiceId!),
      ),
    ].sort();
    for (const invId of invoiceIds) {
      await tx.$queryRaw`SELECT id FROM invoices WHERE id = ${invId} FOR UPDATE`;
      const info = await computeInvoiceOwedUsdCents(
        tx,
        invId,
        payment.exchangeRate?.toString() ?? null,
      );
      if (info.status === "paid" && info.owedCents > 0n) {
        await tx.invoice.update({
          where: { id: invId },
          data: { status: "issued" },
        });
      }
    }

    // Reverse ledger entries linked to this payment
    const day = localDate(now);
    for (const entry of payment.ledger) {
      if (!entry.reversedBy) {
        await postReversal(tx, entry.id, day, reason, actor.userId);
      }
    }

    await logActivity(tx, {
      actorId: actor.userId,
      action: "payment.void",
      propertyId,
      organizationId: payment.organizationId,
      recordId: payment.id,
      reason,
      before: { status: "paid" },
      after: { status: "voided", voidReason: reason },
      messageValues: {
        paymentNumber: payment.number ?? "",
        receiptNumber: payment.receipt?.number ?? "",
        reason,
      },
    });
  });

  const detail = await getPaymentDetail(
    db,
    actor.propertyIds,
    actor.organizationIds,
    paymentId,
    true,
  );
  if (!detail) throw new AppError("INTERNAL");
  return detail;
}
