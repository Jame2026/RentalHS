import type { RoomStatus } from "../enums/room-status.ts";
import type { Rental } from "../schemas/room.schema.ts";
import type {
  PropertyFileKind,
  PropertyInput,
  PropertyStatus,
  PropertyType,
} from "../schemas/property.schema.ts";
import type { Currency } from "./currency.types.ts";

export type RoomSummary = {
  rooms: number;
  occupied: number;
  reserved: number;
  available: number;
  maintenance: number;
  // Whole percent.
  occupancy: number;
};
export type PropertyRow = RoomSummary & {
  id: string;
  code: string;
  name: string;
  nameKm?: string;
  type: PropertyType;
  status: PropertyStatus;
  // On one line.
  address: string;
  archived: boolean;
};
export type PropertyList = {
  rows: (PropertyRow & { canEdit: boolean; canArchive: boolean })[];
  archived: boolean;
  canCreate: boolean;
  sample: boolean;
};
export type RoomRow = {
  id: string;
  unit: string;
  floor: number;
  type: string | null;
  rentMinor: string;
  currency: Currency;
  // What the tenant pays, when it differs from the listed rate. Only for users
  // who may read contracts.
  contractRent: { minor: string; currency: Currency } | null;
  // The tenant living there today, or an empty string.
  tenant: string;
  tenantKm?: string;
  status: RoomStatus;
  movesIn: string | null;
};
// A room that keeps its property from being archived.
export type RoomBlocker = { roomId: string; unit: string };
// The saved form. Owner contacts are blank and billing is null for users who
// may not read contracts. Billing fields never set are blank.
export type PropertyProfile = PropertyInput;
export type PropertyExportRecord = {
  id: string;
  canBill: boolean;
  values: PropertyProfile;
};
export type PropertyFileView = {
  id: string;
  kind: PropertyFileKind;
  title: string;
  fileName: string;
  image: boolean;
  expiresOn: string | null;
  expired: boolean;
};
export type PropertyDetail = {
  id: string;
  code: string;
  name: string;
  profile: PropertyProfile;
  files: PropertyFileView[];
  floors: number;
  // The highest floor with a room on it, or 0.
  highestFloorUsed: number;
  // The whole address on one line.
  address: string;
  addedOn: string;
  addedBy: string | null;
  archived: boolean;
  version: string;
  summary: RoomSummary;
  // Null for users who may not see financial figures.
  rentRoll: { currency: Currency; totalMinor: string }[] | null;
  rooms: RoomRow[];
  page: number;
  limit: number;
  total: number;
  blockers: RoomBlocker[];
  can: {
    addRoom: boolean;
    edit: boolean;
    // Rates, fees, late fee and payment details.
    billing: boolean;
    archive: boolean;
  };
  sample: boolean;
};
export type RoomDetail = RoomRow & {
  propertyId: string;
  property: string;
  propertyArchived: boolean;
  capacity: number | null;
  notes: string;
  isListed?: boolean;
  listingTitle?: string | null;
  listingDescription?: string | null;
  profile?: {
    defaultDeposit: string | null;
    areaSqm: string | null;
    bedCount: number;
    bathroomCount: number;
    hasKitchen: boolean;
    hasBalcony: boolean;
    furnishingStatus: string;
    coverImageUrl: string | null;
    galleryImages: string[];
    electricityRateOverride: string | null;
    waterRateOverride: string | null;
    trashFeeOverride: string | null;
    wifiFeeOverride: string | null;
  };
  meters: {
    utility: "electricity" | "water";
    serial: string;
    value?: string;
    date?: string;
  }[];
  // For users who may open contracts.
  contractId: string | null;
  // Whether the user may switch maintenance on or off now.
  canSetMaintenance: boolean;
  // Whether the user may edit or delete the room.
  canEdit: boolean;
  // An active or upcoming contract.
  hasContract: boolean;
  roomTypeId: string | null;
  version: string;
  maintenance: boolean;
  sample: boolean;
};
export type RoomFormOptions = {
  properties: {
    id: string;
    name: string;
    floors: number[];
    depositMonths: string | null;
    electricityRateOverride: string;
    waterRateOverride: string;
    trashFeeOverride: string;
    wifiFeeOverride: string;
    currency: Currency;
  }[];
  types: { id: string; name: string }[];
};
export type PropertyActionResult = { id: string; sample: boolean };
export type RoomActionResult = PropertyActionResult & { room?: Rental };
