import type { Rental } from "@/shared/rental";
export type TenantAssignment = Pick<Rental, "id" | "unit" | "tenant" | "rent">;
export type TenantActions = {
  onDetails: (row: TenantAssignment) => void;
  onDownload: (row: TenantAssignment) => void;
};
