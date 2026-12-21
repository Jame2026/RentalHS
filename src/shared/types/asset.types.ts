import type {
  AssetCategory,
  AssetCondition,
  AssetLocationType,
  AssetTrackingMode,
  AssetTrackingStatus,
} from "../schemas/asset.schema.ts";
import type { Currency } from "./currency.types.ts";

export type AssetRow = {
  id: string;
  propertyId: string;
  roomId: string | null;
  roomUnit: string | null;
  assetTag: string | null;
  serialNumber: string | null;
  name: string;
  category: AssetCategory;
  trackingMode: AssetTrackingMode;
  brand: string | null;
  model: string | null;
  locationType: AssetLocationType;
  locationDetail: string | null;
  quantity: number;
  condition: AssetCondition;
  trackingStatus: AssetTrackingStatus;
  currency: Currency;
  purchaseDate: string | null;
  purchasePrice: string | null;
  replacementCost: string | null;
  usefulLifeMonths: number | null;
  warrantyExpiryDate: string | null;
  supplierName: string | null;
  receiptUrl: string | null;
  serviceIntervalDays: number | null;
  lastServiceDate: string | null;
  nextServiceDate: string | null;
  photoUrls: string[];
  isTenantOwned: boolean;
  notes: string | null;
  version: string;
  createdAt: string;
};
