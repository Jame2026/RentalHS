import type { Rental } from "@/shared/schemas/room.schema";
export type TenantAssignment = Rental;
export type TenantActions = {
  onDetails: (row: TenantAssignment) => void;
  onDownload: (row: TenantAssignment) => void;
};
