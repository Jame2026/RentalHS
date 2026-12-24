import type { AssignmentAction } from "../schemas/room-assignment.schema.ts";
import type { CheckoutIssue, CheckoutLine } from "./contract.types.ts";
import type { Currency } from "./currency.types.ts";
import type { UnassignedTenant } from "./tenant-profile.types.ts";

export type AssignmentStatus = "occupied" | "available" | "maintenance";
export type LastReading = { value: string; date: string } | null;

export type AssignmentRoom = {
  id: string;
  unit: string;
  floor: number;
  floorName: string | null;
  type: string | null;
  rentMinor: string;
  currency: Currency;
  // Most people allowed, or null for no limit.
  capacity: number | null;
  status: AssignmentStatus;
  electricity: LastReading;
  water: LastReading;
  // Water by person, by room or as a fixed fee needs no reading.
  waterMetered: boolean;
  // Suggested when a tenant moves in.
  depositMinor: string;
  stay: {
    id: string;
    contractId: string;
    tenant: string;
    tenantKm: string;
    people: number;
    startDate: string;
    endDate: string | null;
    // 0 on the last day, negative afterwards.
    daysLeft: number | null;
    // Null when the viewer may not see contract money.
    depositMinor: string | null;
  } | null;
};

export type AssignmentEvent = {
  id: string;
  date: string;
  action: AssignmentAction;
  tenant: string;
  tenantKm: string;
  room: string;
  fromRoom: string | null;
};

export type AssignmentProperty = {
  id: string;
  name: string;
  nameKm: string | null;
  place: string | null;
};

export type RoomAssignmentsView = {
  // Closed floors are remembered for this user.
  viewerId: string;
  properties: AssignmentProperty[];
  property: AssignmentProperty | null;
  today: string;
  rooms: AssignmentRoom[];
  history: AssignmentEvent[];
  // People registered without a room.
  waiting: UnassignedTenant[];
  can: { manage: boolean; contracts: boolean };
  sample: boolean;
};

export type AssignmentHistory = {
  properties: AssignmentProperty[];
  property: AssignmentProperty | null;
  rows: AssignmentEvent[];
  page: number;
  limit: number;
  total: number;
};

export type TransferPreview = {
  currency: Currency;
  issues: CheckoutIssue[];
  // The final invoice of the old room.
  lines: CheckoutLine[];
  invoiceMinor: string;
  oldRentMinor: string;
  newRentMinor: string;
  // Above zero is collected from the tenant, below zero is returned.
  depositMinor: string;
  // First day charged at the new rent.
  rentFrom: string;
  endDate: string | null;
};

export type AssignmentResult = { contractId: string; duplicate: boolean };
