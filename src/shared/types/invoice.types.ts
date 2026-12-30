import type { InvoiceState } from "../schemas/invoice-payment.schema.ts";
import type { MinorAmount } from "./billing.types.ts";
import type { Currency } from "./currency.types.ts";

export type InvoiceRow = {
  id: string;
  number: string;
  tenant: string;
  tenantKm: string;
  property: string;
  room: string;
  period: string | null;
  issueDate: string;
  dueDate: string;
  currency: Currency;
  totalMinor: MinorAmount;
  paidMinor: MinorAmount;
  dueMinor: MinorAmount;
  // KHR per USD saved on the invoice.
  exchangeRate: string | null;
  state: InvoiceState;
};
export type InvoiceLine = {
  id: string;
  kind: string;
  description: string;
  quantity: string;
  unit: string;
  // One for each meter, such as 130 to 150 and 0 to 35.
  readings: { previous: string; current: string }[];
  unitPrice: string;
  // The charge in the currency of its rate.
  sourceMinor: MinorAmount;
  sourceCurrency: Currency;
  amountMinor: MinorAmount;
};
export type InvoiceDetail = InvoiceRow & {
  // Included in paidMinor, not a second deduction.
  advanceMinor?: MinorAmount;
  propertyKm: string;
  address: string;
  language: "en" | "km" | "both";
  lines: InvoiceLine[];
  payments: {
    id: string;
    number: string;
    receipt: string;
    date: string;
    method: string;
    reference: string;
    amountMinor: MinorAmount;
    received: { minor: MinorAmount; currency: Currency } | null;
  }[];
  canPay: boolean;
};
export type InvoiceList = { rows: InvoiceRow[]; sample: boolean };
