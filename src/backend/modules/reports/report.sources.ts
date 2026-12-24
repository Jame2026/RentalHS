import type { ReportSource } from "./report.query";
import {
  roomAssignmentHistory,
  roomOccupancy,
  vacantRooms,
} from "./report.rooms";

// The query of each ready report, by its key.
export const reportSources: Record<string, ReportSource> = {
  "vacant-rooms": vacantRooms,
  "room-occupancy": roomOccupancy,
  "room-assignment-history": roomAssignmentHistory,
};
