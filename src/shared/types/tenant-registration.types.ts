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
  rent: number; // whole USD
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
