import {
  amenities,
  lateFeeTypes,
  propertyStatuses,
  propertyTypes,
  waterBases,
} from "@/shared/schemas/property.schema";
import { roomKinds, furnishings } from "@/shared/schemas/room.schema";
import { currencies } from "@/shared/constants/currencies";

export type Sheet = "Property" | "Room";
export type Field = {
  key: string;
  label: string;
  initial?: string;
  choices?: readonly string[];
  required?: boolean;
  hint?: string;
  // Added later, so older workbooks import without it.
  added?: boolean;
};
type Section = [string, Field[]];
const yesNo = ["Yes", "No"];
const flag = (key: string, label: string): Field => ({
  key,
  label,
  choices: yesNo,
  initial: "No",
});
const field = (
  key: string,
  label: string,
  initial = "",
  required = false,
  choices?: readonly string[],
  hint?: string,
): Field => ({ key, label, initial, required, choices, hint });
const property: Section[] = [
  [
    "propDetails",
    [
      field("name", "propName", "", true),
      field("code", "propCode", "", false, undefined, "propCodeHint"),
      field("type", "propType", "room_rental", true, propertyTypes),
      field("status", "propStatus", "active", true, propertyStatuses),
      field("floors", "propFloors", "1", true, undefined, "fieldFloors"),
      field("description", "propDescription"),
    ],
  ],
  [
    "propAddress",
    [
      field("address", "propStreet", "", true),
      field("commune", "propCommune"),
      field("district", "propDistrict", "", true),
      field("province", "propProvince", "", true),
      field("country", "propCountry", "Cambodia", true),
      field("postalCode", "propPostalCode"),
      field("latitude", "propLatitude"),
      field("longitude", "propLongitude"),
      field("mapsUrl", "propMapsUrl"),
    ],
  ],
  [
    "propPanelContacts",
    [
      field("ownerName", "propOwnerName", "", true),
      field("ownerPhone", "propOwnerPhone", "", true, undefined, "excelPhone"),
      field("ownerEmail", "propOwnerEmail"),
      field("managerName", "propManagerName"),
      field("managerPhone", "propManagerPhone"),
      { ...field("managerEmail", "propManagerEmail"), added: true },
      field("emergencyContact", "propEmergency"),
    ],
  ],
  [
    "propPanelTerms",
    [
      field("billing.currency", "propCurrency", "USD", true, currencies),
      field(
        "billing.electricityRate",
        "propElectricityRate",
        "",
        true,
        undefined,
        "excelRate",
      ),
      field(
        "billing.waterBasis",
        "propWaterBasis",
        "metered",
        true,
        waterBases,
      ),
      field(
        "billing.waterRate",
        "propWaterRate",
        "",
        true,
        undefined,
        "excelRate",
      ),
      field(
        "billing.dueDay",
        "propDueDay",
        "",
        true,
        undefined,
        "propDueDayHint",
      ),
      field(
        "billing.depositMonths",
        "propDepositMonths",
        "1",
        false,
        undefined,
        "propDepositMonthsHint",
      ),
      ...["trashFee", "wifiFee", "motorbikeFee", "carFee", "commonFee"].map(
        (k) => field("billing." + k, "propFee_" + k),
      ),
      field("billing.lateFeeType", "propLateFee", "none", false, lateFeeTypes),
      field("billing.lateFeeValue", "propLateFeeValue"),
      field("billing.graceDays", "propGraceDays"),
    ],
  ],
  [
    "propPayment",
    [
      field("billing.bankName", "propBankName"),
      field("billing.accountName", "propAccountName"),
      field("billing.accountNumber", "propAccountNumber"),
      field("billing.paymentNote", "propPaymentNote"),
    ],
  ],
  [
    "propAmenities",
    amenities.map((k) => flag("amenities." + k, "propAmenity_" + k)),
  ],
  [
    "propPanelRules",
    [
      field("curfew", "propCurfew", "", false, undefined, "excelTime"),
      flag("petsAllowed", "propPetsAllowed"),
      flag("smokingAllowed", "propSmokingAllowed"),
      field("houseRules", "propHouseRules"),
    ],
  ],
];
const room: Section[] = [
  [
    "roomDetails",
    [
      field("propertyId", "regProperty", "", true, undefined, "excelProperty"),
      field("unit", "roomNumber", "", true),
      field("floor", "roomFloor", "", true, undefined, "roomGround"),
      field("roomTypeId", "roomType", "Standard", true, roomKinds),
      field("capacity", "roomCapacity", "2", true),
      field("currency", "currency", "", false, currencies, "excelCurrency"),
      field("rent", "roomRate", "", true),
      field(
        "defaultDeposit",
        "roomDeposit",
        "",
        false,
        undefined,
        "excelDeposit",
      ),
      field("status", "status", "available", true, [
        "available",
        "maintenance",
      ]),
    ],
  ],
  [
    "roomPhysical",
    [
      field("areaSqm", "roomArea"),
      field("bedCount", "roomBeds", "1"),
      field("bathroomCount", "roomBaths", "1"),
      flag("hasBalcony", "roomBalcony"),
      flag("hasKitchen", "roomKitchen"),
      field(
        "furnishingStatus",
        "roomFurnishing",
        "UNFURNISHED",
        false,
        furnishings,
      ),
      field("notes", "roomNotes"),
    ],
  ],
  [
    "roomMeters",
    [
      field("electricityMeter", "roomElectricityNumber"),
      field("lastElectricReading", "roomElectric"),
      field("waterMeter", "roomWaterNumber"),
      field("lastWaterReading", "roomWater"),
      field(
        "lastMeterReadingDate",
        "roomReadOn",
        "",
        false,
        undefined,
        "excelDate",
      ),
    ],
  ],
  [
    "roomOverrides",
    [
      field("electricityRateOverride", "roomPowerRate"),
      field("waterRateOverride", "roomWaterRate"),
      field("trashFeeOverride", "roomTrash"),
      field("wifiFeeOverride", "roomWifi"),
    ].map((f) => ({ ...f, hint: "roomInherit" })),
  ],
  [
    "roomMedia",
    [
      field("coverImageUrl", "roomCover"),
      field("galleryImages", "roomGallery"),
    ],
  ],
];

export function sections(sheet: Sheet, canBill = true): Section[] {
  if (sheet === "Room") return room;
  const required: Field[] = [];
  const optional: Section[] = [];
  for (const [title, fields] of property) {
    const rest: Field[] = [];
    for (const field of fields) {
      if (!canBill && field.key.startsWith("billing.")) continue;
      (field.required ? required : rest).push(field);
    }
    if (rest.length) optional.push([title, rest]);
  }
  return [["excelRequired", required], ...optional];
}
export const isFlag = (f: Field) => f.choices === yesNo;
