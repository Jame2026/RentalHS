"use client";
import { useLocale, useTranslations } from "next-intl";
import { endingSoonDays } from "@/shared/schemas/room-assignment.schema";
import type { AssignmentRoom } from "@/shared/types/room-assignment.types";
import { formatDay, formatMonthName } from "@/shared/utils/date";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";
import { localName } from "@/shared/utils/localized";
import { useDaysLeft } from "./RoomParts";
import {
  monthCount,
  timelineBar,
  timelineMonths,
  timelinePosition,
} from "./timeline";

function barColor({ status, stay }: AssignmentRoom) {
  if (status === "available")
    return "border border-dashed border-success-text/50 bg-tint-success text-success-text";
  if (!stay) return "bg-base-300 text-base-content";
  const days = stay.daysLeft;
  if (days !== null && days < 0) return "bg-error/25 text-base-content";
  if (days !== null && days <= endingSoonDays)
    return "bg-amber-300/70 text-base-content dark:bg-amber-500/40";
  return "bg-blue-300/70 text-base-content dark:bg-blue-500/40";
}

// Twelve months of stays, one line per room. A click opens the room's details.
export function AssignmentCalendar({
  rooms,
  today,
  selected,
  onSelect,
}: {
  rooms: AssignmentRoom[];
  today: string;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const daysLeft = useDaysLeft();
  const months = timelineMonths(today);
  const now = timelinePosition(today, months[0]);
  const grid = "grid grid-cols-[4.5rem_minmax(0,1fr)]";
  return (
    <section
      aria-label={t("asnViewCalendar")}
      className="panel overflow-x-auto p-3"
    >
      <div className="min-w-[44rem]">
        <div className={grid} aria-hidden="true">
          <span />
          <div className="grid grid-cols-12">
            {months.map((month) => (
              <span
                key={month}
                title={`${formatMonthName(month, locale)} ${month.slice(0, 4)}`}
                className="border-l border-base-300 px-1 py-1 text-xs font-semibold text-secondary-text khmer-safe"
              >
                {formatMonthName(month, locale)}
              </span>
            ))}
          </div>
        </div>
        <div className="relative">
          <ul>
            {rooms.map((room) => {
              const { stay, status } = room;
              const active = room.id === selected;
              const { left, width } = timelineBar(room, today, months[0]);
              const name = stay
                ? localName(stay.tenant, stay.tenantKm, locale)
                : t("asnStatus_" + status);
              const remaining = stay ? daysLeft(stay.daysLeft) : "";
              const dates = stay
                ? `${formatDay(stay.startDate, locale)} – ${
                    stay.endDate
                      ? formatDay(stay.endDate, locale)
                      : t("conOpenEnded")
                  }`
                : "";
              const label = [name, dates, remaining]
                .filter(Boolean)
                .join(" · ");
              return (
                <li
                  key={room.id}
                  className={`${grid} items-center border-t border-base-300 ${active ? "bg-tint-primary" : ""}`}
                >
                  <button
                    type="button"
                    aria-label={t("asnRoomTitle", { room: room.unit })}
                    aria-pressed={active}
                    className={`sticky left-0 z-20 min-h-12 px-1 text-left leading-tight ${active ? "bg-tint-primary" : "bg-base-100"}`}
                    onClick={() => onSelect(room.id)}
                  >
                    <span className="block font-semibold">{room.unit}</span>
                    <span className="block text-xs text-secondary-text tabular-nums">
                      {formatLedgerMoney(room.rentMinor, room.currency).replace(
                        /\.00$/,
                        "",
                      )}
                    </span>
                  </button>
                  <div className="relative h-12">
                    {width > 0 && (
                      <button
                        type="button"
                        aria-label={`${t("asnRoomTitle", { room: room.unit })}: ${label}`}
                        title={label}
                        style={{ left: left + "%", width: width + "%" }}
                        className={`absolute inset-y-1.5 flex items-center justify-between gap-2 overflow-hidden rounded-md px-2 text-left text-xs whitespace-nowrap hover:brightness-95 ${barColor(room)} ${active ? "outline outline-2 -outline-offset-2 outline-primary" : ""}`}
                        onClick={() => onSelect(room.id)}
                      >
                        <span className="truncate font-semibold khmer-safe">
                          {name}
                        </span>
                        {/* A short bar has room for the name only. */}
                        {width > (100 / monthCount) * 4 && (
                          <span className="shrink-0 khmer-safe">
                            {remaining}
                          </span>
                        )}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 left-[4.5rem]"
          >
            <span
              className="absolute inset-y-0 z-10 border-l-2 border-error"
              style={{ left: now + "%" }}
            />
          </div>
        </div>
        <div className={grid}>
          <span />
          <p className="relative h-7 text-xs font-semibold text-error-text">
            <span
              className="absolute top-1 -translate-x-1/2 whitespace-nowrap khmer-safe"
              style={{ left: now + "%" }}
            >
              {t("asnToday", { date: formatDay(today, locale) })}
            </span>
          </p>
        </div>
      </div>
    </section>
  );
}
