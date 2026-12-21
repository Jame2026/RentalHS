import type { DepositQuery } from "@/shared/schemas/deposit.schema";
import type { Currency } from "@/shared/types/currency.types";
import type {
  DepositContract,
  DepositDetail,
  DepositRow,
  DepositSummary,
  DepositTransactionRow,
} from "@/shared/types/deposit.types";
import type { OutstandingInvoice } from "@/shared/types/tenant-ledger.types";
import { CurrencyTotals } from "../billing/billing.mapper";
import { depositStatus, depositTotals } from "./deposit.calculator";

// Demo data only (DEMO_MODE). Production reads deposits and
// deposit_transactions. Amounts are in minor units.
type Seed = {
  tenant: string;
  property: string;
  room: string;
  receivedOn: string;
  amount: bigint;
  currency?: Currency;
  notes?: string;
  transactions?: (Pick<DepositTransactionRow, "type" | "date"> & {
    amount: bigint;
  } & Partial<DepositTransactionRow>)[];
  invoices?: [number: string, dueDate: string, dueMinor: string][];
};

const houseA = "ផ្ទះជួល A";
const houseB = "ផ្ទះជួលមេគង្គ";
const seeds: Seed[] = [
  {
    tenant: "សុខ ដារ៉ា",
    property: houseA,
    room: "A-101",
    receivedOn: "2026-12-01",
    amount: 32000n,
    invoices: [
      ["INV-202611-00007", "2026-12-08", "12000"],
      ["INV-202612-00011", "2027-01-08", "36850"],
    ],
  },
  {
    tenant: "ចាន់ ស្រីនាង",
    property: houseA,
    room: "A-102",
    receivedOn: "2026-11-16",
    amount: 28000n,
    transactions: [
      {
        type: "applied",
        date: "2026-12-10",
        amount: 6500n,
        invoice: "INV-202611-00008",
        payment: "PAY-2026-000031",
      },
    ],
  },
  {
    tenant: "គឹម វណ្ណា",
    property: houseA,
    room: "B-201",
    receivedOn: "2026-10-03",
    amount: 42000n,
  },
  {
    tenant: "Sam Lee",
    property: houseA,
    room: "B-202",
    receivedOn: "2026-09-12",
    amount: 35000n,
    transactions: [
      {
        type: "forfeited",
        date: "2026-12-15",
        amount: 5000n,
        reason: "ជញ្ជាំងខូច",
      },
      {
        type: "refunded",
        date: "2026-12-15",
        amount: 30000n,
        method: "aba",
        reference: "ABA-88121",
      },
    ],
  },
  {
    tenant: "ជា ពិសី",
    property: houseA,
    room: "B-203",
    receivedOn: "2026-08-20",
    amount: 38000n,
  },
  {
    tenant: "លី សុភ័ក្រ",
    property: houseB,
    room: "101",
    receivedOn: "2026-07-05",
    amount: 480000n,
    currency: "KHR",
  },
  {
    tenant: "ហេង បុប្ផា",
    property: houseB,
    room: "102",
    receivedOn: "2026-06-18",
    amount: 520000n,
    currency: "KHR",
    transactions: [
      {
        type: "applied",
        date: "2026-11-09",
        amount: 120000n,
        invoice: "INV-202610-00015",
        payment: "PAY-2026-000027",
      },
    ],
  },
  {
    tenant: "ម៉ៅ រតនា",
    property: houseB,
    room: "201",
    receivedOn: "2026-05-22",
    amount: 15000n,
    transactions: [
      {
        type: "refunded",
        date: "2026-10-31",
        amount: 15000n,
        method: "cash",
      },
    ],
  },
  {
    tenant: "ទេព ច័ន្ទ",
    property: houseB,
    room: "202",
    receivedOn: "2026-04-14",
    amount: 18000n,
  },
  {
    tenant: "នួន វិចិត្រ",
    property: houseB,
    room: "301",
    receivedOn: "2026-03-08",
    amount: 21000n,
  },
  {
    tenant: "រស់ មករា",
    property: houseB,
    room: "302",
    receivedOn: "2026-02-11",
    amount: 21000n,
    transactions: [
      {
        type: "voided",
        date: "2026-02-11",
        amount: 21000n,
        reason: "បញ្ចូលខុសបន្ទប់",
      },
    ],
  },
  {
    tenant: "ឡុង សុជាតា",
    property: houseB,
    room: "303",
    receivedOn: "2026-01-19",
    amount: 24000n,
    notes: "បង់ជាពីរដង",
  },
];

const recordedBy = "អ្នកប្រើសាកល្បង";

function toDetail(seed: Seed, index: number): DepositDetail {
  const number = String(index + 1).padStart(4, "0");
  const currency = seed.currency ?? "USD";
  const transactions = (seed.transactions ?? []).map(
    ({ amount, ...item }, line): DepositTransactionRow => ({
      id: `sample-deposit-${index + 1}-${line + 1}`,
      invoice: null,
      payment: null,
      method: null,
      reference: null,
      reason: null,
      recordedBy,
      reversalOf: null,
      reversed: false,
      ...item,
      amountMinor: amount.toString(),
    }),
  );
  const totals = depositTotals(
    seed.amount,
    transactions.map((item) => ({
      type: item.type,
      amountMinor: BigInt(item.amountMinor),
      reversalOfId: item.reversalOf,
    })),
  );
  return {
    id: "sample-deposit-" + (index + 1),
    tenantId: "sample-tenant",
    tenant: seed.tenant,
    contractId: "sample-contract-" + (index + 1),
    contract: "RC-2026-" + number,
    property: seed.property,
    room: seed.room,
    receivedOn: seed.receivedOn,
    currency,
    amountMinor: seed.amount.toString(),
    appliedMinor: totals.applied.toString(),
    refundedMinor: totals.refunded.toString(),
    forfeitedMinor: totals.forfeited.toString(),
    remainingMinor: totals.remaining.toString(),
    status: depositStatus(seed.amount, totals),
    method: index % 3 ? "cash" : "khqr",
    reference: index % 3 ? null : "KHQR-" + number,
    notes: seed.notes ?? null,
    recordedBy,
    transactions,
    invoices: (seed.invoices ?? []).map(
      ([number, dueDate, dueMinor]): OutstandingInvoice => ({
        id: "sample-" + number,
        number,
        dueDate,
        currency,
        dueMinor,
      }),
    ),
    canManage: true,
    sample: true,
  };
}

const deposits = seeds.map(toDetail);

export const sampleDeposit = (id: string) =>
  deposits.find((row) => row.id === id);

export function sampleDeposits({ q, status, page, limit }: DepositQuery): {
  rows: DepositRow[];
  total: number;
} {
  const matching = deposits.filter(
    (row) =>
      (!q || row.tenant.toLowerCase().includes(q.toLowerCase())) &&
      (!status || row.status === status),
  );
  return {
    rows: matching.slice((page - 1) * limit, page * limit),
    total: matching.length,
  };
}

export function sampleSummary(): DepositSummary {
  const sum = (key: keyof DepositRow) =>
    deposits
      .reduce(
        (totals, row) => totals.add(row.currency, BigInt(row[key])),
        new CurrencyTotals(),
      )
      .toJSON();
  return {
    held: sum("remainingMinor"),
    applied: sum("appliedMinor"),
    refunded: sum("refundedMinor"),
    forfeited: sum("forfeitedMinor"),
  };
}

export const sampleContracts = (): DepositContract[] =>
  deposits
    .filter((row) => row.status !== "settled")
    .map((row) => ({
      id: row.contractId,
      reference: row.contract,
      tenant: row.tenant,
      property: row.property,
      room: row.room,
      currency: row.currency,
    }));
