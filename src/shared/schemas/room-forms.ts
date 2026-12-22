import { templateCatalog, type TemplateField } from "./form-templates";

const field = (
  section: number,
  key: string,
  labelKey: string,
  required = false,
): TemplateField => ({ section, key, labelKey, required });

/** Fields of the Add room form, grouped as the form shows them. */
export const roomFormFields: TemplateField[] = [
  field(1, "propertyId", "regProperty", true),
  field(1, "unit", "roomNumber", true),
  field(1, "floor", "roomFloor", true),
  field(1, "roomTypeId", "roomType", true),
  field(1, "capacity", "roomCapacity", true),
  field(1, "rent", "roomRate", true),
  field(1, "currency", "currency", true),
  field(1, "defaultDeposit", "roomDeposit", true),
  field(1, "status", "status", true),
  field(2, "areaSqm", "roomArea"),
  field(2, "furnishingStatus", "roomFurnishing"),
  field(2, "bedCount", "roomBeds"),
  field(2, "bathroomCount", "roomBaths"),
  field(2, "hasBalcony", "roomBalcony"),
  field(2, "hasKitchen", "roomKitchen"),
  field(2, "notes", "roomNotes"),
  field(3, "electricityMeter", "roomElectricityMeter"),
  field(3, "lastElectricReading", "roomElectric"),
  field(3, "waterMeter", "roomWaterMeter"),
  field(3, "lastWaterReading", "roomWater"),
  field(3, "lastMeterReadingDate", "roomReadOn"),
  field(4, "electricityRateOverride", "roomPowerRate"),
  field(4, "waterRateOverride", "roomWaterRate"),
  field(4, "trashFeeOverride", "roomTrash"),
  field(4, "wifiFeeOverride", "roomWifi"),
  field(5, "coverImageUrl", "roomCover"),
  field(5, "galleryImages", "roomGallery"),
];
export const roomFormSections: Record<number, string> = {
  1: "roomRequiredInfo",
  2: "roomPhysical",
  3: "roomMeters",
  4: "roomOverrides",
  5: "roomMedia",
};

const catalog = templateCatalog(roomFormFields);
export const roomFormsSchema = catalog.schema;
export const initialRoomForms = catalog.initial;
export const readRoomCatalog = catalog.read;
