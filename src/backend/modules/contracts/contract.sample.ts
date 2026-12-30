import type {
  CheckoutInput,
  ContractQuery,
} from "@/shared/schemas/contract.schema";
import type {
  CheckoutPreview,
  ContractDetail,
  ContractInvoicePreview,
  ContractRow,
} from "@/shared/types/contract.types";
import { addDays, contractState, daysRemaining } from "@/shared/utils/contract";
import { localDate } from "@/shared/utils/date";
import { splitDeposit, splitFits } from "@/shared/utils/deposit-split";
import { AppError } from "../../errors/app-error";
import { calculateContract, fromMinor } from "../billing/billing.calculator";
import { toBillableContract } from "../billing/billing.mapper";
import type { ContractInput } from "../billing/billing.types";
import { sampleDeposit } from "../deposits/deposit.sample";
import { minorAmount } from "./contract.common";

// Demo data only (DEMO_MODE), built on the sample deposits so both pages show
// the same contracts. Nothing done with it is saved.
const recordedBy = "អ្នកប្រើសាកល្បង";
const policy = { proration: "daily" as const, applyAdvance: false, dueDays: 7 };
const exchangeRate = { rate: "4000", date: "2026-01-01" };

function build(index: number, today: string): ContractDetail | null {
  const deposit = sampleDeposit("sample-deposit-" + (index + 1));
  if (!deposit) return null;
  const { currency } = deposit;
  const settled = deposit.status === "settled";
  const startDate = deposit.receivedOn;
  // One about to end, one already past its end date, the rest a year long.
  let endDate = addDays(startDate, 364);
  if (index === 0) endDate = addDays(today, 23);
  if (index === 2) endDate = addDays(today, -5);
  if (settled) endDate = "2026-12-15";
  const status = settled ? "terminated" : "active";
  const usd = currency === "USD";
  const id = deposit.contractId;
  const email = index === 1 ? null : `tenant${index + 1}@example.com`;
  return {
    id,
    reference: deposit.contract,
    tenant: deposit.tenant,
    tenantId: deposit.tenantId,
    tenantEmail: email,
    property: deposit.property,
    room: deposit.room,
    roomId: "sample-room-" + (index + 1),
    roomType: "Studio",
    capacity: 2,
    startDate,
    endDate,
    currency,
    rentMinor: usd ? "12000" : "480000",
    state: contractState(
      { status, endDate, renewed: false, renewal: false },
      today,
    ),
    agreement:
      index === 0
        ? { status: "details_missing", missingCount: 5 }
        : index === 1
          ? { status: "ready_to_print", missingCount: 0 }
          : index === 2
            ? { status: "waiting_for_thumbprints", missingCount: 0 }
            : index === 3
              ? { status: "signed", missingCount: 0 }
              : null,
    daysRemaining: daysRemaining(endDate, today),
    dueDay: index % 2 ? null : 16,
    defaultDueDay: null,
    defaultDueDays: 7,
    waterFeeMinor: "0",
    internetFeeMinor: usd ? "500" : "20000",
    maintenanceFeeMinor: null,
    trashFeeMinor: null,
    currencies: {
      internetFee: currency,
      ...(index === 0 && { waterRate: currency }),
    },
    motorbikes: 1,
    cars: 0,
    monthlyFees: [
      {
        kind: "internet",
        description: "Internet",
        amountMinor: usd ? "500" : "20000",
        currency,
        isDefault: false,
      },
    ],
    advanceMinor: index === 0 ? "12000" : "0",
    electricityRate: {
      unitPrice: "1000",
      currency: "KHR",
      isDefault: true,
      basis: "metered",
    },
    waterRate:
      index === 0
        ? { unitPrice: "0.5", currency, isDefault: false, basis: "metered" }
        : {
            unitPrice: "2000",
            currency: "KHR",
            isDefault: true,
            basis: "metered",
          },
    movedOutOn: settled ? "2026-12-15" : null,
    createdBy: recordedBy,
    createdOn: startDate,
    version: "sample",
    occupants: [
      {
        id: `${id}-1`,
        tenantId: deposit.tenantId,
        name: deposit.tenant,
        relationship: "tenant",
        contact: "012 345 678",
        email,
        birthDate: "1996-04-12",
        idMasked: "•••••5678",
        stayFrom: startDate,
        movedOutOn: settled ? "2026-12-15" : null,
      },
      ...(index === 0
        ? [
            {
              id: `${id}-2`,
              tenantId: null,
              name: "សុខ សុភា",
              relationship: "បងប្អូន",
              contact: "098 111 222",
              email: null,
              birthDate: null,
              idMasked: null,
              stayFrom: startDate,
              movedOutOn: addDays(today, -4),
            },
          ]
        : []),
    ],
    occupantCount: settled ? 0 : 1,
    documents: [],
    deposit:
      deposit.status === "voided"
        ? null
        : {
            status: deposit.status,
            count: 1,
            receivedOn: deposit.receivedOn,
            method: deposit.method,
            reference: deposit.reference,
            amountMinor: deposit.amountMinor,
            appliedMinor: deposit.appliedMinor,
            refundedMinor: deposit.refundedMinor,
            forfeitedMinor: deposit.forfeitedMinor,
            heldMinor: deposit.remainingMinor,
          },
    invoices: deposit.invoices,
    meters: settled
      ? []
      : (["electricity", "water"] as const).map((utility) => ({
          id: `${id}-${utility}`,
          serial: (utility === "water" ? "W-" : "E-") + deposit.room,
          utility,
          value: utility === "water" ? "100" : "1200",
          date: "2026-11-30",
        })),
    renewedFrom: null,
    renewedBy: null,
    lastEmail: null,
    can: {
      manage: true,
      settle: true,
      invoice: true,
      revealId: true,
      renew: !settled,
      checkout: !settled,
    },
    emailBlock: email ? null : "address",
    sample: true,
  };
}

function all(today: string) {
  const rows: ContractDetail[] = [];
  for (let index = 0; ; index++) {
    const row = build(index, today);
    if (!row) return rows;
    rows.push(row);
  }
}

export function sampleContract(id: string, today = localDate()) {
  const contract = all(today).find((row) => row.id === id);
  if (!contract) throw new AppError("NOT_FOUND");
  return contract;
}

export function sampleContractList(
  { q, state, agreement, page, limit }: ContractQuery,
  today = localDate(),
): { rows: ContractRow[]; total: number } {
  const text = q?.toLowerCase();
  const rows = all(today).filter(
    (row) =>
      (!state || row.state === state) &&
      (!agreement || row.agreement?.status === agreement) &&
      (!text ||
        row.tenant.toLowerCase().includes(text) ||
        row.room.toLowerCase().includes(text)),
  );
  return {
    rows: rows.slice((page - 1) * limit, page * limit),
    total: rows.length,
  };
}

// A checkout uses the typed readings; an ordinary month assumes 40 units.
function billing(
  contract: ContractDetail,
  checkout?: CheckoutInput,
): ContractInput {
  const { currency } = contract;
  const utility = (kind: "electricity" | "water") => ({
    meters: contract.meters
      .filter((meter) => meter.utility === kind)
      .map((meter) => ({
        meterId: meter.id,
        serial: meter.serial,
        previous: meter.value,
        current: checkout
          ? (checkout.readings.find((row) => row.meterId === meter.id)?.value ??
            null)
          : String(Number(meter.value) + 40),
      })),
    rate: contract[kind === "water" ? "waterRate" : "electricityRate"],
  });
  return {
    id: contract.id,
    reference: contract.reference,
    tenantId: contract.tenantId,
    tenant: contract.tenant,
    propertyId: "sample",
    property: contract.property,
    floor: "1",
    roomId: contract.roomId,
    room: contract.room,
    currency,
    rent: fromMinor(BigInt(contract.rentMinor), currency),
    startDate: contract.startDate,
    endDate: checkout?.moveOutDate ?? contract.endDate,
    fees: [
      {
        description: "Internet",
        amountMinor: BigInt(contract.internetFeeMinor ?? "0"),
        currency,
      },
    ],
    charges: (checkout?.charges ?? []).map((charge, index) => ({
      id: String(index),
      kind: "charge",
      description: charge.description,
      amountMinor: minorAmount(charge.amount, currency),
      currency,
    })),
    electricity: utility("electricity"),
    water: utility("water"),
    invoice: null,
  };
}

export function sampleInvoicePreview(
  id: string,
  period: string,
): ContractInvoicePreview {
  const contract = sampleContract(id);
  const input = billing(contract);
  const known = contract.invoices.find((row) =>
    row.number.startsWith("INV-" + period.replace("-", "")),
  );
  if (known) input.invoice = { id: known.id, number: known.number };
  const covered =
    period >= contract.startDate.slice(0, 7) &&
    (!contract.endDate || period <= contract.endDate.slice(0, 7));
  const context = {
    period,
    exchangeRate,
    policy: { ...policy, proration: "full" as const },
  };
  return {
    period,
    contract: covered
      ? toBillableContract(
          input,
          calculateContract(input, context),
          context.exchangeRate,
        )
      : null,
    sample: true,
  };
}

export function sampleCheckout(
  id: string,
  input: CheckoutInput,
  today = localDate(),
): CheckoutPreview {
  const contract = sampleContract(id, today);
  if (input.moveOutDate > today || input.moveOutDate < contract.startDate)
    throw new AppError("INVALID_INPUT");
  for (const { meterId, value } of input.readings) {
    const meter = contract.meters.find((row) => row.id === meterId);
    if (!meter || Number(value) < Number(meter.value))
      throw new AppError("INVALID_INPUT");
  }
  const { currency } = contract;
  const { settlement } = input;
  const result = calculateContract(billing(contract, input), {
    period: input.moveOutDate.slice(0, 7),
    exchangeRate,
    policy,
  });
  const owed = contract.invoices.reduce(
    (sum, row) => sum + BigInt(row.dueMinor),
    result.totalMinor,
  );
  const paidAhead = BigInt(contract.advanceMinor);
  const advance = paidAhead < owed ? paidAhead : owed;
  const held = BigInt(contract.deposit?.heldMinor ?? "0");
  const split = settlement
    ? splitDeposit(settlement.mode, held, owed - advance, {
        applied: minorAmount(settlement.applied, currency),
        refunded: minorAmount(settlement.refunded, currency),
        forfeited: minorAmount(settlement.forfeited, currency),
      })
    : { applied: 0n, refunded: 0n, forfeited: 0n };
  if (settlement && !splitFits(split, held, owed - advance))
    throw new AppError("INVALID_INPUT");
  return {
    currency,
    issues: result.issues.includes("missingReading") ? ["missingReading"] : [],
    lines: result.lines
      .filter((line) => line.amountMinor !== 0n)
      .map((line) => ({
        kind: line.kind,
        description: line.description,
        quantity: line.quantity,
        amountMinor: line.amountMinor.toString(),
      })),
    billedMonth: null,
    unbilledMonths: [],
    owedMinor: owed.toString(),
    heldMinor: held.toString(),
    creditMinor: (paidAhead - advance).toString(),
    cancelsRenewal: null,
    totals: {
      invoiceMinor: result.totalMinor.toString(),
      advanceMinor: advance.toString(),
      appliedMinor: split.applied.toString(),
      refundedMinor: split.refunded.toString(),
      forfeitedMinor: split.forfeited.toString(),
      debtMinor: (owed - advance - split.applied).toString(),
    },
    sample: true,
  };
}
