import { useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { roomStatuses } from "@/shared/constants/statuses";
import type { PropertyDetail } from "@/shared/types/property.types";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";
import { Button } from "@/frontend/components/ui/Button";
import { DataTable } from "@/frontend/components/ui/DataTable";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { Input } from "@/frontend/components/ui/Input";
import { Pagination } from "@/frontend/components/ui/Pagination";
import { Select } from "@/frontend/components/ui/Select";
import { MagnifyingGlassIcon, PlusIcon } from "@/frontend/lib/icons";
import { RoomStatusBadge } from "../../rooms/RoomStatusBadge";

export function RoomsCard({
  settings,
  property,
  q,
  status,
  onAdd,
}: {
  settings: boolean;
  property: PropertyDetail;
  q: string;
  status: string;
  onAdd: () => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const { rooms, page, limit, total, summary, can } = property;

  // Search, filter and page live in the URL, so a link reopens the same view.
  function navigate(change: { q?: string; status?: string; page?: number }) {
    const next = { q, status, page: 1, ...change };
    const query = new URLSearchParams();
    if (settings) query.set("settings", "1");
    if (next.q) query.set("q", next.q);
    if (next.status) query.set("status", next.status);
    if (next.page > 1) query.set("page", String(next.page));
    const search = query.toString();
    startTransition(() =>
      router.push(search ? `${pathname}?${search}` : pathname, {
        scroll: false,
      }),
    );
  }
  const link =
    "link link-primary text-primary-text no-underline hover:underline";
  return (
    <section
      aria-labelledby="property-rooms"
      aria-busy={pending}
      className="panel min-w-0 overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
        <h2 id="property-rooms" className="text-lg khmer-safe">
          {t("rooms")}
        </h2>
        {summary.rooms > 0 && (
          // The key resets the fields when the URL changes, as with Back.
          <form
            key={`${q}|${status}`}
            role="search"
            className="flex w-full flex-wrap gap-2 sm:w-auto"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              navigate({ q: String(form.get("q")).trim() });
            }}
          >
            <div className="flex w-full gap-2 sm:w-72">
              <Input
                type="search"
                name="q"
                aria-label={t("propRoomSearch")}
                placeholder={t("propRoomSearch")}
                maxLength={80}
                defaultValue={q}
              />
              <Button
                type="submit"
                className="btn-square border-base-300 bg-base-100"
                aria-label={t("depFilter")}
              >
                <MagnifyingGlassIcon aria-hidden="true" className="size-4" />
              </Button>
            </div>
            <Select
              className="w-full sm:w-44"
              aria-label={t("status")}
              value={status}
              onChange={(event) => navigate({ status: event.target.value })}
            >
              <option value="">{t("propAllStatuses")}</option>
              {roomStatuses.map((key) => (
                <option key={key} value={key}>
                  {t(key)}
                </option>
              ))}
            </Select>
          </form>
        )}
      </div>
      <div
        className={`border-t border-base-300 ${pending ? "opacity-60" : ""}`}
      >
        {rooms.length ? (
          <DataTable
            className="min-w-[640px] text-sm"
            columns={[
              { key: "room", label: t("regRoom") },
              { key: "floor", label: t("roomFloor") },
              { key: "type", label: t("roomType") },
              { key: "rate", label: t("propRate"), align: "end" },
              { key: "tenant", label: t("propCurrentTenant") },
              { key: "status", label: t("status") },
            ]}
          >
            {rooms.map((room) => (
              <tr key={room.id} className="hover:bg-base-200">
                <td className="font-medium whitespace-nowrap">
                  <Link
                    className={link}
                    href={`/${locale}/rooms/${encodeURIComponent(room.id)}`}
                  >
                    {room.unit}
                  </Link>
                </td>
                <td className="tabular-nums">{room.floor}</td>
                <td>{room.type ?? "—"}</td>
                <td className="text-right whitespace-nowrap tabular-nums">
                  {formatLedgerMoney(room.rentMinor, room.currency)}
                  {room.contractRent && (
                    <span className="block text-xs text-secondary-text khmer-safe">
                      {t("propContractRent", {
                        amount: formatLedgerMoney(
                          room.contractRent.minor,
                          room.contractRent.currency,
                        ),
                      })}
                    </span>
                  )}
                </td>
                <td className="khmer-safe">
                  {room.tenant ? (
                    <Link
                      className="rounded hover:text-primary-text hover:underline"
                      href={`/${locale}/tenants/${encodeURIComponent(room.id)}`}
                    >
                      {room.tenant}
                    </Link>
                  ) : (
                    "—"
                  )}
                </td>
                <td>
                  <RoomStatusBadge
                    status={room.status}
                    movesIn={room.movesIn}
                  />
                </td>
              </tr>
            ))}
          </DataTable>
        ) : (
          <EmptyState>
            <span className="khmer-safe">
              {t(summary.rooms ? "empty" : "propNoRooms")}
            </span>
            {!summary.rooms && can.addRoom && (
              <Button className="btn-primary mx-auto mt-4 flex" onClick={onAdd}>
                <PlusIcon aria-hidden="true" className="size-4" />
                {t("add")}
              </Button>
            )}
          </EmptyState>
        )}
        <Pagination
          page={page}
          pages={Math.max(1, Math.ceil(total / limit))}
          setPage={(next) => navigate({ page: next })}
        />
      </div>
    </section>
  );
}
