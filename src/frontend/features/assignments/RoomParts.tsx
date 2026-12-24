"use client";
import { useTranslations } from "next-intl";
import {
  endingSoonDays,
  type AssignmentAction,
} from "@/shared/schemas/room-assignment.schema";
import { roomKinds } from "@/shared/schemas/room.schema";
import type {
  AssignmentEvent,
  AssignmentStatus,
} from "@/shared/types/room-assignment.types";
import { Badge, type BadgeTone } from "@/frontend/components/ui/Badge";

const tones: Record<AssignmentStatus, BadgeTone> = {
  occupied: "occupied",
  available: "success",
  maintenance: "neutral",
};

export function StatusBadge({ status }: { status: AssignmentStatus }) {
  const t = useTranslations();
  return (
    <Badge tone={tones[status]} className="h-auto min-h-5 whitespace-nowrap">
      {t("asnStatus_" + status)}
    </Badge>
  );
}

// "38 days left", or how long ago the contract ended. Empty without an end.
export function useDaysLeft() {
  const t = useTranslations();
  return (days: number | null) => {
    if (days === null) return "";
    if (days === 0) return t("asnLastDay");
    return days < 0
      ? t("asnExpired", { days: String(-days) })
      : t("asnDaysLeft", { days: String(days) });
  };
}

export function DaysLeft({ days }: { days: number | null }) {
  const text = useDaysLeft()(days);
  if (days === null) return null;
  let color = "text-secondary-text";
  if (days < 0) color = "text-error-text";
  else if (days <= endingSoonDays) color = "text-warning-text";
  return <span className={`text-xs khmer-safe ${color}`}>{text}</span>;
}

const types: Record<string, string> = {
  "single room": "asnType_single",
  "1 bedroom": "asnType_bed1",
  "2 bedrooms": "asnType_bed2",
};

// Usual room types in the reader's language. Others stay as they were typed.
export function useTypeName() {
  const t = useTranslations();
  return (type: string) => {
    const kind = roomKinds.findIndex((name) => name === type);
    if (kind >= 0) return t("roomKind" + kind);
    const key = types[type.toLowerCase()];
    return key ? t(key) : type;
  };
}

const actionColors: Record<AssignmentAction, string> = {
  move_in: "text-success-text",
  transfer: "text-primary-text",
  move_out: "text-warning-text",
};
export function ActionName({ action }: { action: AssignmentAction }) {
  const t = useTranslations();
  return (
    <span className={`font-semibold khmer-safe ${actionColors[action]}`}>
      {t("asnAction_" + action)}
    </span>
  );
}

export const roomsOf = ({ fromRoom, room }: AssignmentEvent) =>
  fromRoom ? `${fromRoom} → ${room}` : room;
