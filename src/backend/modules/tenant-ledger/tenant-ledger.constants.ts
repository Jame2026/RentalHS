import type { LedgerEntryType } from "../../../shared/types/tenant-ledger.types.ts";

export const ledgerAudit = {
  payment: "payment.record",
  reversal: "ledger.reverse",
  export: "ledger.export",
} as const;

// Source types keep each posting traceable to its authoritative record.
export const sourceTypes = {
  invoiceItem: "invoice_item",
  payment: "payment",
  deposit: "deposit",
  reversal: "reversal",
} as const;

// Invoice item kinds and the ledger type each posts as. Discounts are stored
// as negative items and post as credits.
export const itemTypes: Record<string, LedgerEntryType> = {
  rent: "rent",
  fee: "fee",
  electricity: "electricity",
  water: "water",
  charge: "additional_charge",
  discount: "discount",
  penalty: "penalty",
  other: "additional_charge",
};

export const reversalType = (type: LedgerEntryType): LedgerEntryType =>
  type === "payment" || type === "advance_payment"
    ? "payment_reversal"
    : type.startsWith("deposit_")
      ? "deposit_reversal"
      : "invoice_reversal";

export const minorDigits = { USD: 2, KHR: 0 } as const;
