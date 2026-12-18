export const RoomStatus = { OCCUPIED: "occupied", VACANT: "vacant" } as const;
export type RoomStatus = (typeof RoomStatus)[keyof typeof RoomStatus];
