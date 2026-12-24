// Synthetic demo data for DEMO_MODE only. Production requests never read it.
import type { InvoiceDetail, InvoiceRow } from "@/shared/types/invoice.types";
import { calculateContract } from "../billing/billing.calculator";
import { sampleContracts, sampleExchangeRate } from "../billing/billing.sample";
import { readingPairs } from "./invoice.repository";

export function sampleInvoices(): InvoiceDetail[] {
  return sampleContracts().flatMap((contract, index) => {
    const result = calculateContract(contract, {
      period: "2026-11",
      exchangeRate: sampleExchangeRate,
      policy: { proration: "full", applyAdvance: false, dueDays: 7 },
    });
    if (result.status !== "unbilled") return [];
    const total = result.totalMinor.toString();
    const paid = index % 3 === 0;
    return [
      {
        id: "sample-invoice-" + (index + 1),
        number: "INV-202611-" + String(index + 1).padStart(5, "0"),
        tenant: contract.tenant,
        tenantKm: contract.tenant,
        property: contract.property,
        propertyKm: contract.property,
        address: "",
        room: contract.room,
        period: "2026-11",
        issueDate: "2026-11-30",
        dueDate: "2026-12-07",
        currency: contract.currency,
        totalMinor: total,
        paidMinor: paid ? total : "0",
        dueMinor: paid ? "0" : total,
        exchangeRate: sampleExchangeRate.rate,
        state: paid ? "paid" : "overdue",
        language: "both",
        lines: result.lines.map((line, at) => ({
          id: String(at),
          kind: line.kind,
          description: line.description,
          quantity: line.quantity,
          unit: String(line.snapshot.unit ?? ""),
          readings: readingPairs(line.snapshot.meters),
          unitPrice: line.unitPrice,
          sourceMinor: line.sourceMinor.toString(),
          sourceCurrency: line.sourceCurrency,
          amountMinor: line.amountMinor.toString(),
        })),
        payments: [],
        canPay: false,
      } satisfies InvoiceDetail,
    ];
  });
}

// What the list shows of an invoice.
export const toInvoiceRow = (invoice: InvoiceDetail): InvoiceRow => ({
  id: invoice.id,
  number: invoice.number,
  tenant: invoice.tenant,
  tenantKm: invoice.tenantKm,
  property: invoice.property,
  room: invoice.room,
  period: invoice.period,
  issueDate: invoice.issueDate,
  dueDate: invoice.dueDate,
  currency: invoice.currency,
  totalMinor: invoice.totalMinor,
  paidMinor: invoice.paidMinor,
  dueMinor: invoice.dueMinor,
  exchangeRate: invoice.exchangeRate,
  state: invoice.state,
});
