export const RoomStatus = {
  OCCUPIED: "occupied",
  RESERVED: "reserved",
  AVAILABLE: "available",
  MAINTENANCE: "maintenance",
} as const;
export type RoomStatus = (typeof RoomStatus)[keyof typeof RoomStatus];
