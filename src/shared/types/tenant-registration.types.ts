import type { Currency } from "./currency.types.ts";

// The meter in service and its latest reading, when the room has one.
export type OpenMeter = {
  serial: string;
  value: string | null;
  date: string | null;
};
export type RegistrationRoom = {
  id: string;
  unit: string;
  property: string;
  // The listed rate as a decimal string.
  rent: string;
  currency: Currency;
  // The property's standard deposit in months of rent, such as "1.5".
  defaultDeposit?: string | null;
  depositMonths: string | null;
  electricity: OpenMeter | null;
  water: OpenMeter | null;
  // Whether the user may set terms and record money for this property.
  canRecordMoney: boolean;
};
export type RegistrationResult = {
  tenantId: string;
  // Null when no room was chosen.
  contractId: string | null;
  reference: string | null;
  receipt: string | null;
};
