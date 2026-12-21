import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { Rental } from "@/shared/schemas/room.schema";
import { roomKinds } from "@/shared/schemas/room.schema";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";
import { RoomStatusBadge } from "./RoomStatusBadge";

export function RoomList({
  rows,
  onDetails,
}: {
  rows: Rental[];
  onDetails: (id: string) => void;
}) {
  const t = useTranslations(),
    locale = useLocale();
  return (
    <table className="table block md:table">
      <thead className="hidden bg-base-200 md:table-header-group">
        <tr>
          {["roomNumber", "roomType", "status", "tenant", "roomRate"].map(
            (k) => (
              <th key={k} scope="col">
                {t(k)}
              </th>
            ),
          )}
        </tr>
      </thead>
      <tbody className="block md:table-row-group">
        {rows.map((row) => {
          const index = roomKinds.findIndex((name) => name === row.type);
          const temporary = row.id.startsWith("demo-");
          return (
            <tr
              key={row.id}
              className="grid grid-cols-2 items-center gap-2 border-t border-base-300 p-4 md:table-row [&>td]:max-md:p-0"
            >
              <td className="col-span-2">
                <div className="flex items-center gap-3">
                  {row.coverImageUrl && (
                    /* eslint-disable-next-line @next/next/no-img-element -- External room URLs are loaded directly by the viewer. */
                    <img
                      alt=""
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="size-12 rounded-lg object-cover"
                      src={row.coverImageUrl}
                    />
                  )}
                  <div className="min-w-0 break-words">
                    {temporary ? (
                      <strong>{row.unit}</strong>
                    ) : (
                      <Link
                        className="font-semibold text-primary-text hover:underline"
                        href={
                          "/" + locale + "/rooms/" + encodeURIComponent(row.id)
                        }
                      >
                        {row.unit}
                      </Link>
                    )}
                    <div className="text-sm text-secondary-text">
                      {[
                        row.property,
                        row.floor != null
                          ? t("roomFloor") + " " + row.floor
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </div>
                </div>
              </td>
              <td>
                {index < 0 ? (row.type ?? "—") : t("roomKind" + index)}
                {row.capacity != null && (
                  <div className="text-xs text-secondary-text">
                    {t("roomCapacity")} · {row.capacity}
                  </div>
                )}
              </td>
              <td>
                <RoomStatusBadge status={row.status} movesIn={row.movesIn} />
              </td>
              <td>
                <button
                  type="button"
                  className="link link-hover text-left break-words text-primary-text"
                  aria-label={t("details") + " " + row.unit}
                  onClick={() => onDetails(row.id)}
                >
                  {row.tenant || t("details")}
                </button>
              </td>
              <td className="font-semibold tabular-nums">
                {formatLedgerMoney(row.rentMinor, row.currency)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
