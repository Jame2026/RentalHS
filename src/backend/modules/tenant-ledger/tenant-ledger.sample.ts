import type { Currency } from "@/shared/types/currency.types";
import type {
  LedgerDetails,
  LedgerEntryType,
  LedgerTenant,
  OutstandingInvoice,
} from "@/shared/types/tenant-ledger.types";

// Demo data only (DEMO_MODE). Production reads tenant_ledger_entries.
export const sampleTenant: LedgerTenant = {
  id: "sample-tenant",
  code: "TN-2026-0001",
  name: "សុខ ដារ៉ា",
  property: "ផ្ទះជួល A",
  room: "A-101",
  contract: "RC-2026-0001",
  status: "active",
};

export type SampleEntry = {
  id: string;
  date: string;
  sequence: bigint;
  type: LedgerEntryType;
  description: string;
  details: LedgerDetails;
  reference: string;
  referenceKind: "invoice" | "payment" | "deposit";
  currency: Currency;
  debitMinor: bigint;
  creditMinor: bigint;
  method?: "aba" | "khqr" | "cash";
};

const entry = (
  index: number,
  date: string,
  type: LedgerEntryType,
  reference: string,
  side: "debit" | "credit",
  minor: number,
  details: LedgerDetails = {},
  currency: Currency = "USD",
): SampleEntry => ({
  id: "sample-entry-" + index,
  date,
  sequence: BigInt(index),
  type,
  description: type,
  details,
  reference,
  referenceKind: reference.startsWith("INV")
    ? "invoice"
    : reference.startsWith("PAY")
      ? "payment"
      : "deposit",
  currency,
  debitMinor: side === "debit" ? BigInt(minor) : 0n,
  creditMinor: side === "credit" ? BigInt(minor) : 0n,
  method: details.method as SampleEntry["method"],
});

const december = { period: "2026-12" };

export const sampleEntries: SampleEntry[] = [
  entry(1, "2026-12-01", "deposit_required", "DEP-2026-0001", "debit", 12000, {
    contract: "RC-2026-0001",
  }),
  entry(2, "2026-12-01", "deposit_received", "DEP-2026-0001", "credit", 12000),
  entry(3, "2026-12-01", "advance_payment", "PAY-2026-0001", "credit", 12000, {
    method: "aba",
  }),
  entry(4, "2026-12-01", "rent", "INV-202612-0001", "debit", 12000, december),
  entry(5, "2026-12-01", "fee", "INV-202612-0001", "debit", 500, {
    ...december,
    label: "Internet",
  }),
  entry(6, "2026-12-01", "electricity", "INV-202612-0001", "debit", 3750, {
    ...december,
    quantity: "150",
    unit: "kWh",
    previous: "1200",
    current: "1350",
  }),
  entry(7, "2026-12-01", "water", "INV-202612-0001", "debit", 600, {
    ...december,
    quantity: "12",
    unit: "m³",
    previous: "100",
    current: "112",
  }),
  entry(8, "2026-12-05", "payment", "PAY-2026-0002", "credit", 4850, {
    method: "khqr",
  }),
  entry(
    9,
    "2026-12-10",
    "additional_charge",
    "INV-202612-0002",
    "debit",
    4000,
    { ...december, label: "Garbage collection" },
    "KHR",
  ),
  entry(
    10,
    "2026-12-12",
    "payment",
    "PAY-2026-0003",
    "credit",
    4000,
    {
      method: "cash",
    },
    "KHR",
  ),
];

export const sampleOutstanding: OutstandingInvoice[] = [];
