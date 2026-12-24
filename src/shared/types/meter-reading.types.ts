import type { UtilityKind } from "../schemas/meter-reading.schema.ts";
import type { BillingProperty, MinorAmount } from "./billing.types.ts";
import type { Currency } from "./currency.types.ts";

export type MeterCell = {
  // "flat" water is charged by person, by room or as a fixed fee.
  kind: "metered" | "flat" | "none";
  meterId: string | null;
  serial: string;
  // Null when the meter has never been read.
  previous: string | null;
  current: string | null;
  // Usage this period on meters that were replaced, such as "20".
  earlier: string;
  // Null until every reading is in.
  usage: string | null;
  // Null for users who do not see money.
  charge: { minor: MinorAmount; currency: Currency } | null;
  rate: { unitPrice: string; currency: Currency } | null;
};

export type MeterReadingRow = {
  contractId: string;
  roomId: string;
  room: string;
  property: string;
  tenant: string;
  tenantKm: string;
  // An invoice uses these readings, so they no longer change.
  billed: boolean;
} & Record<UtilityKind, MeterCell>;

export type MeterReadingsView = {
  period: string;
  propertyId: string | null;
  properties: BillingProperty[];
  // The one property on screen, or null when several are listed.
  place: { name: string; nameKm: string; area: string } | null;
  // False for a month that has not started, or without the permission.
  canSave: boolean;
  canBill: boolean;
  rows: MeterReadingRow[];
  sample: boolean;
};

export type ReadingOutcome =
  | "saved"
  | "unchanged"
  // Below the previous reading, or above a later one.
  | "lower"
  | "higher"
  | "billed"
  // No earlier reading, and not marked as a new meter.
  | "needsStart"
  | "tooEarly"
  | "failed";
export type SaveReadingsResult = {
  results: {
    contractId: string;
    utility: UtilityKind;
    outcome: ReadingOutcome;
    // The number the reading may not go below, or above.
    limit?: string;
  }[];
};
export type MeterReadingsPageData =
  | { state: "denied" }
  | { state: "notFound" }
  | ({ state: "ready" } & MeterReadingsView);
