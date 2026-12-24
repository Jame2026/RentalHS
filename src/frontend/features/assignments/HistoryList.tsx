"use client";
import { useLocale, useTranslations } from "next-intl";
import type { AssignmentEvent } from "@/shared/types/room-assignment.types";
import { formatDay } from "@/shared/utils/date";
import { localName } from "@/shared/utils/localized";
import { ActionName, roomsOf } from "./RoomParts";

export function HistoryList({ rows }: { rows: AssignmentEvent[] }) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <ul className="divide-y divide-base-300 text-sm">
      {rows.map((row) => (
        <li
          key={row.id}
          className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-3 gap-y-1 py-2.5 sm:grid-cols-[8rem_7rem_minmax(0,1fr)]"
        >
          <span className="text-secondary-text khmer-safe">
            {formatDay(row.date, locale)}
          </span>
          <ActionName action={row.action} />
          <span className="break-words max-sm:col-span-2 khmer-safe">
            {localName(row.tenant, row.tenantKm, locale)} ·{" "}
            {t("asnRoomTitle", { room: roomsOf(row) })}
          </span>
        </li>
      ))}
    </ul>
  );
}
