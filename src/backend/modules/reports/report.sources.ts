import type { ReportSource } from "./report.query";
import {
  monthlyBilling,
  rentalIncome,
  securityDeposits,
} from "./report.billing";
import {
  collectionsReport,
  outstandingBalances,
  overduePayments,
} from "./report.collections";
import {
  roomAssignmentHistory,
  roomOccupancy,
  vacantRooms,
} from "./report.rooms";
import {
  contractExpiration,
  currentTenants,
  tenantLedgerReport,
  tenantMasterlist,
} from "./report.tenants";

// The query of each ready report, by its key.
export const reportSources: Record<string, ReportSource> = {
  "tenant-masterlist": tenantMasterlist,
  "current-tenants": currentTenants,
  "tenant-ledger": tenantLedgerReport,
  "contract-expiration": contractExpiration,
  "vacant-rooms": vacantRooms,
  "room-occupancy": roomOccupancy,
  "room-assignment-history": roomAssignmentHistory,
  "monthly-billing": monthlyBilling,
  "rental-income": rentalIncome,
  "security-deposits": securityDeposits,
  collections: collectionsReport,
  "outstanding-balances": outstandingBalances,
  "overdue-payments": overduePayments,
};
