"use client";
import { useId } from "react";
import { useLocale, useTranslations } from "next-intl";
import type {
  AssignmentRoom,
  AssignmentStatus,
} from "@/shared/types/room-assignment.types";
import { formatDay } from "@/shared/utils/date";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";
import { localName } from "@/shared/utils/localized";
import { ChevronDownIcon } from "@/frontend/lib/icons";
import { DaysLeft, StatusBadge, useTypeName } from "./RoomParts";
import { peopleOf } from "./RoomPanel";

export const statuses: AssignmentStatus[] = [
  "occupied",
  "available",
  "maintenance",
];

export function FloorSection({
  rooms,
  shown,
  open,
  selected,
  onToggle,
  onSelect,
}: {
  // Every room of the floor, and those the filter lets through.
  rooms: AssignmentRoom[];
  shown: AssignmentRoom[];
  open: boolean;
  selected: string | null;
  onToggle: () => void;
  onSelect: (id: string) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const typeName = useTypeName();
  const id = useId();
  const [{ floor, floorName }] = rooms;
  // "Floor 1" is translated; a name such as "Garden" is shown as it is.
  const name =
    floorName && !/^floor \d+$/i.test(floorName.trim())
      ? floorName
      : t("asnFloor", { number: String(floor) });
  const totals = statuses
    .map((status) => ({
      status,
      count: rooms.filter((room) => room.status === status).length,
    }))
    .filter(({ count }) => count > 0)
    .map(({ status, count }) => `${t("asnStatus_" + status)} ${count}`)
    .join(" · ");
  const label = "text-xs text-secondary-text khmer-safe md:hidden";
  return (
    <section className="panel overflow-hidden">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left hover:bg-base-200"
          onClick={onToggle}
        >
          <ChevronDownIcon
            aria-hidden="true"
            className={`size-4 shrink-0 ${open ? "" : "-rotate-90"}`}
          />
          <span className="font-semibold khmer-safe">{name}</span>
          <span className="text-sm text-secondary-text khmer-safe">
            {totals}
          </span>
        </button>
      </h2>
      <div id={id} hidden={!open}>
        <table className="table block md:table">
          <thead className="hidden bg-base-200 md:table-header-group">
            <tr>
              {[
                "asnRoom",
                "asnType",
                "tenant",
                "asnPeople",
                "asnContract",
                "asnStatus",
              ].map((key) => (
                <th key={key} scope="col">
                  {t(key)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="block md:table-row-group">
            {shown.map((room) => {
              const { stay } = room;
              const active = room.id === selected;
              return (
                <tr
                  key={room.id}
                  aria-current={active || undefined}
                  className={`grid grid-cols-2 items-start gap-x-3 gap-y-2 border-t border-base-300 p-4 md:table-row [&>td]:max-md:border-0 [&>td]:max-md:p-0 ${active ? "bg-tint-primary" : ""}`}
                >
                  <td>
                    <button
                      type="button"
                      aria-label={t("asnRoomTitle", { room: room.unit })}
                      aria-pressed={active}
                      className="min-h-8 font-semibold text-primary-text hover:underline"
                      onClick={() => onSelect(room.id)}
                    >
                      {room.unit}
                    </button>
                  </td>
                  <td className="max-md:order-2">
                    <div className="khmer-safe">
                      {room.type ? typeName(room.type) : "—"}
                    </div>
                    <div className="text-xs text-secondary-text tabular-nums">
                      {formatLedgerMoney(room.rentMinor, room.currency).replace(
                        /\.00$/,
                        "",
                      )}
                    </div>
                  </td>
                  <td className="font-semibold break-words max-md:order-3 khmer-safe">
                    {(stay && localName(stay.tenant, stay.tenantKm, locale)) ||
                      "—"}
                  </td>
                  <td className="tabular-nums whitespace-nowrap max-md:order-4">
                    <span className={label}>{t("asnPeople")} </span>
                    {peopleOf(room)}
                  </td>
                  <td className="max-md:order-5">
                    {stay ? (
                      <>
                        <div className="text-sm khmer-safe">
                          {formatDay(stay.startDate, locale)} –{" "}
                          {stay.endDate
                            ? formatDay(stay.endDate, locale)
                            : t("conOpenEnded")}
                        </div>
                        <DaysLeft days={stay.daysLeft} />
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="max-md:order-1 max-md:justify-self-end">
                    <StatusBadge status={room.status} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
