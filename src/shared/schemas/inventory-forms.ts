import { templateCatalog, type TemplateField } from "./form-templates";

function field(
  section: number,
  key: string,
  labelKey: string,
  required = false,
): TemplateField {
  return { section, key, labelKey, required };
}
export const stockFields = [
  field(1, "propertyId", "invFieldProperty", true),
  field(1, "name", "invFieldName", true),
  field(1, "sku", "invCode", true),
  field(1, "category", "invFieldCategory", true),
  field(1, "subcategory", "invSub"),
  field(1, "brand", "invBrand"),
  field(1, "unit", "invFieldUnit", true),
  field(2, "opening", "invOpeningFields"),
  field(2, "currency", "invFieldCurrency", true),
  field(2, "lowStockLevel", "invFieldLowStock"),
  field(2, "storageLocation", "invStorage"),
  field(2, "preferredSupplier", "invPreferred"),
  field(3, "image", "invImage"),
  field(3, "barcode", "invBarcode"),
  field(3, "notes", "invFieldNotes"),
];
export const assetFields = [
  field(1, "propertyId", "invFieldProperty", true),
  field(1, "name", "assetFieldName", true),
  field(1, "category", "invFieldCategory", true),
  field(1, "trackingMode", "assetFieldTrackingMode", true),
  field(1, "location", "assetFieldLocationType", true),
  field(1, "quantity", "invFieldQuantity", true),
  field(1, "condition", "assetFieldCondition", true),
  field(1, "status", "assetFieldStatus", true),
  field(1, "conditionNotes", "assetFieldConditionNotes"),
  field(1, "accessories", "assetFieldAccessories"),
  field(1, "image", "invImage"),
  field(2, "assetTag", "assetFieldTag"),
  field(2, "serialNumber", "assetFieldSerial"),
  field(2, "brand", "assetFieldBrand"),
  field(2, "model", "assetFieldModel"),
  field(2, "currency", "invFieldCurrency", true),
  field(2, "purchasePrice", "assetFieldPurchasePrice"),
  field(2, "replacementCost", "assetFieldReplacementCost"),
  field(2, "usefulLife", "assetFieldUsefulLife"),
  field(2, "purchaseDate", "assetFieldPurchaseDate"),
  field(2, "warranty", "assetFieldWarranty"),
  field(2, "supplier", "invFieldSupplier"),
  field(2, "contact", "assetFieldVendorContact"),
  field(2, "tenantOwned", "assetFieldTenantOwned"),
  field(2, "notes", "invFieldNotes"),
  field(3, "serviceInterval", "assetFieldServiceInterval"),
  field(3, "nextService", "invServiceDue"),
  field(3, "lastService", "assetFieldLastService"),
];
export const stockCatalog = templateCatalog(stockFields);
export const assetCatalog = templateCatalog(assetFields);
