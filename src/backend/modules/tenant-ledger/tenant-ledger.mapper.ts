import type {
  LedgerDetails,
  LedgerRow,
  LedgerTotals,
} from "@/shared/types/tenant-ledger.types";
import type { Currency } from "@/shared/types/currency.types";
import { balanceStatus, runningBalances } from "./tenant-ledger.calculator";
import type { EntryRecord } from "./tenant-ledger.repository";

const isoDay = (value: Date) => value.toISOString().slice(0, 10);

export function toRow(record: EntryRecord, balance: bigint): LedgerRow {
  return {
    id: record.id,
    date: isoDay(record.transactionDate),
    postedAt: record.createdAt.toISOString(),
    type: record.type,
    description: record.description,
    details: (record.details ?? {}) as LedgerDetails,
    reference: record.reference,
    referenceKind: record.depositId
      ? "deposit"
      : record.paymentId
        ? "payment"
        : record.invoiceId
          ? "invoice"
          : record.reversalOfId
            ? "adjustment"
            : null,
    currency: record.currency,
    debitMinor: record.debitMinor.toString(),
    creditMinor: record.creditMinor.toString(),
    balanceMinor: balance.toString(),
    reversed: !!record.reversedBy,
  };
}

export function toRows(records: EntryRecord[], start: bigint) {
  return runningBalances(start, records).map((row) =>
    toRow(row, row.balanceMinor),
  );
}

export function toTotals(
  currency: Currency,
  values: {
    opening: bigint;
    debit: bigint;
    credit: bigint;
    count: number;
    depositHeld: bigint;
  },
): LedgerTotals {
  const ending = values.opening + values.debit - values.credit;
  return {
    currency,
    openingMinor: values.opening.toString(),
    debitMinor: values.debit.toString(),
    creditMinor: values.credit.toString(),
    endingMinor: ending.toString(),
    status: balanceStatus(ending),
    count: values.count,
    depositHeldMinor: values.depositHeld.toString(),
  };
}
