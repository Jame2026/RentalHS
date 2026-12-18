import { RoomStatus } from "../enums/room-status.ts";
import { PaymentStatus } from "../enums/payment-status.ts";
import { ContractStatus } from "../enums/contract-status.ts";

export const roomStatuses = Object.values(RoomStatus);
export const paymentStatuses = Object.values(PaymentStatus);
export const contractStatuses = Object.values(ContractStatus);

export function roomStatus(tenant: string): RoomStatus {
  return tenant.trim() ? RoomStatus.OCCUPIED : RoomStatus.VACANT;
}
