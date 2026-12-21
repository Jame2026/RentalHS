import type { Currency } from "@/shared/types/currency.types";
import type { OutstandingInvoice } from "@/shared/types/tenant-ledger.types";
import type { ledgerPaymentMethods } from "@/shared/schemas/tenant-ledger.schema";
import { localDate } from "@/shared/utils/date";
import {
  splitDeposit,
  splitFits,
  type DepositSplit,
  type SettlementMode,
} from "@/shared/utils/deposit-split";
import { fromKhmerNumber } from "@/shared/utils/khmer-number";
import { parseTyped } from "@/frontend/features/deposits/components/deposit-amount";

export type SettlementForm = {
  mode: SettlementMode;
  applied: string;
  refunded: string;
  forfeited: string;
  method: (typeof ledgerPaymentMethods)[number];
  reference: string;
  date: string;
  reason: string;
};

export type SettlementProblem = "split" | "owed" | "reason" | "date" | null;

export const emptySettlement = (): SettlementForm => ({
  mode: "apply",
  applied: "0",
  refunded: "0",
  forfeited: "0",
  method: "cash",
  reference: "",
  date: localDate(),
  reason: "",
});

// Like parseTyped, but empty and zero are zero. Null when it is not an amount.
export function parseZero(value: string, currency: Currency) {
  if (/^0*(\.0{0,2})?$/.test(fromKhmerNumber(value.trim()))) return 0n;
  return parseTyped(value, currency);
}

// The amounts the form stands for, and the first thing wrong with it.
export function readSettlement(
  form: SettlementForm,
  held: bigint,
  owed: bigint,
  currency: Currency,
  receivedOn: string,
): { split: DepositSplit; problem: SettlementProblem } {
  const [applied, refunded, forfeited] = [
    form.applied,
    form.refunded,
    form.forfeited,
  ].map((value) => parseZero(value, currency));
  const typed = applied !== null && refunded !== null && forfeited !== null;
  const split = splitDeposit(
    form.mode,
    held,
    owed,
    typed ? { applied, refunded, forfeited } : undefined,
  );
  let problem: SettlementProblem = null;
  if (split.applied > owed) problem = "owed";
  else if (!splitFits(split, held, owed)) problem = "split";
  else if (split.forfeited > 0n && !form.reason.trim()) problem = "reason";
  else if (!form.date || form.date < receivedOn || form.date > localDate())
    problem = "date";
  return { split, problem };
}

// Values the server accepts: empty amounts become zero.
export const settlementInput = (form: SettlementForm) => ({
  ...form,
  applied: form.applied.trim() || "0",
  refunded: form.refunded.trim() || "0",
  forfeited: form.forfeited.trim() || "0",
});

export const totalDue = (invoices: OutstandingInvoice[]) =>
  invoices.reduce((sum, row) => sum + BigInt(row.dueMinor), 0n);
