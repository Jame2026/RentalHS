import { roomKinds } from "../../../shared/schemas/room.schema";
import type { PropertyRoomsQuery } from "@/shared/schemas/property.schema";
import type {
  PropertyDetail,
  PropertyProfile,
  PropertyRow,
  RoomDetail,
  RoomFormOptions,
  RoomRow,
} from "@/shared/types/property.types";
import { fullAddress } from "@/shared/utils/address";
import { countRooms, summarizeRooms } from "@/shared/utils/room";
import { sample } from "../dashboard/sample";
import { pageRooms } from "./property.queries";

// The demo property: three floors and the nine rooms of the demo lists.
const types = ["Single Room", "Studio", "1 Bedroom Unit", "2 Bedroom Unit"].map(
  (name, index) => ({ id: "type-" + (index + 1), name }),
);
const placed: Record<string, [floor: number, type: number]> = {
  "1": [1, 1],
  "2": [1, 1],
  "3": [1, 0],
  "4": [2, 2],
  "5": [2, 2],
  "6": [2, 1],
  "7": [3, 3],
  "8": [3, 2],
  "9": [3, 1],
};
const profile: PropertyProfile = {
  name: "ផ្ទះជួល A",
  code: "PROP-001",
  type: "room_rental",
  status: "active",
  floors: "3",
  description: "Three-storey rental house with parking and security cameras.",
  address: "12, St. 271",
  commune: "Sangkat Toul Tumpung",
  district: "Khan Chamkarmon",
  province: "Phnom Penh",
  postalCode: "",
  country: "Cambodia",
  latitude: "",
  longitude: "",
  mapsUrl: "",
  ownerName: "Sok Sophal",
  ownerPhone: "012 345 678",
  ownerEmail: "",
  ownerSex: "",
  ownerYear: "",
  ownerNationalId: "",
  ownerAddress: "",
  managerName: "Chan Dara",
  managerPhone: "098 111 222",
  managerEmail: "",
  emergencyContact: "",
  amenities: ["parking", "cctv", "wifi"],
  curfew: "23:00",
  petsAllowed: false,
  smokingAllowed: false,
  houseRules: "",
  billing: {
    currency: "USD",
    electricityRate: "0.25",
    waterBasis: "metered",
    waterRate: "0.5",
    trashFee: "1",
    wifiFee: "5",
    motorbikeFee: "",
    carFee: "20",
    commonFee: "",
    dueDay: "5",
    graceDays: "3",
    lateFeeType: "percentage",
    lateFeeValue: "2",
    depositMonths: "1",
    bankName: "ABA Bank",
    accountName: "SOK SOPHAL",
    accountNumber: "000 123 456",
    paymentNote: "",
  },
};
const property = {
  id: "demo",
  code: profile.code,
  name: profile.name,
  address: fullAddress(profile),
};

const rows = (): RoomRow[] =>
  sample.map((room) => {
    const [floor, type] = placed[room.id];
    return {
      ...room,
      floor,
      type: types[type].name,
      // One tenant agreed a lower rent, to show both amounts.
      contractRent:
        room.id === "4" ? { minor: "40000", currency: "USD" } : null,
    };
  });

export function samplePropertyRow(): PropertyRow {
  const { type, status } = profile;
  return { ...property, type, status, ...countRooms(sample), archived: false };
}

export function samplePropertyDetail(
  id: string,
  query: PropertyRoomsQuery,
): PropertyDetail | null {
  if (id !== property.id) return null;
  const { rentRoll, ...summary } = summarizeRooms(sample);
  return {
    ...property,
    profile,
    files: [],
    floors: 3,
    highestFloorUsed: 3,
    addedBy: null,
    addedOn: "2026-10-28",
    archived: false,
    version: "2026-10-28T03:00:00.000Z",
    summary,
    rentRoll,
    ...pageRooms(rows(), query),
    blockers: sample
      .filter((room) => room.tenant)
      .map(({ id: roomId, unit }) => ({ roomId, unit })),
    can: { addRoom: true, edit: true, billing: true, archive: true },
    sample: true,
  };
}

export function sampleRoomDetail(id: string): RoomDetail | null {
  const room = rows().find((row) => row.id === id);
  if (!room) return null;
  return {
    ...room,
    propertyId: property.id,
    property: property.name,
    propertyArchived: false,
    capacity: 2,
    notes: "",
    meters: [{ utility: "electricity", serial: room.unit + "-E" }],
    contractId: null,
    maintenance: room.status === "maintenance",
    canSetMaintenance: !room.tenant,
    canEdit: true,
    hasContract: !!room.tenant,
    roomTypeId:
      "kind-" +
      Math.max(
        0,
        roomKinds.findIndex((name) => name === room.type),
      ),
    version: "2026-12-01T00:00:00.000Z",
    sample: true,
  };
}

export const sampleRoomOptions = (): RoomFormOptions => ({
  properties: [
    {
      id: property.id,
      name: property.name,
      floors: [1, 2, 3, 0],
      depositMonths: "1",
      electricityRateOverride: "0.25",
      waterRateOverride: "0.5",
      trashFeeOverride: "1",
      wifiFeeOverride: "5",
      currency: "USD",
    },
  ],
  types: roomKinds.map((name, i) => ({ id: "kind-" + i, name })),
});
