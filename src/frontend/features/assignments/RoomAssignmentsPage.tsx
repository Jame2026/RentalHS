"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { endingSoonDays } from "@/shared/schemas/room-assignment.schema";
import type {
  AssignmentStatus,
  RoomAssignmentsView,
} from "@/shared/types/room-assignment.types";
import { formatDay } from "@/shared/utils/date";
import { localName } from "@/shared/utils/localized";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { Select } from "@/frontend/components/ui/Select";
import { BillingSummaryCard } from "@/frontend/features/billing/components/BillingSummaryCard";
import {
  Bars3Icon,
  CalendarDaysIcon,
  CheckIcon,
  ClockIcon,
  PlusIcon,
  UserIcon,
  WrenchScrewdriverIcon,
} from "@/frontend/lib/icons";
import { AssignmentCalendar } from "./AssignmentCalendar";
import { useClosedFloors } from "./closed-floors";
import { FloorSection, statuses } from "./FloorSection";
import { HistoryList } from "./HistoryList";
import { RoomPanel, type PanelAction } from "./RoomPanel";

export function RoomAssignmentsPage({ view }: { view: RoomAssignmentsView }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const [filter, setFilter] = useState<AssignmentStatus | "all">("all");
  const [calendar, setCalendar] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [action, setAction] = useState<PanelAction>(null);
  const [saved, setSaved] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const { closed, toggle } = useClosedFloors(view.viewerId);
  const { rooms, property, properties } = view;

  const count = (status: AssignmentStatus) =>
    rooms.filter((room) => room.status === status).length;
  const soon = rooms.filter(({ stay }) => {
    const days = stay?.daysLeft ?? null;
    return days !== null && days >= 0 && days <= endingSoonDays;
  }).length;
  const shown = rooms.filter(
    (room) => filter === "all" || room.status === filter,
  );
  const floors = [...new Set(shown.map((room) => room.floor))];
  const room = rooms.find((row) => row.id === selected);
  const free = rooms.filter((row) => row.status === "available");

  // On a phone the panel is below the list, so bring it into view.
  function show(id: string, next: PanelAction) {
    setSelected(id);
    setAction(next);
    setSaved(false);
    requestAnimationFrame(() => {
      const box = panel.current;
      if (!box) return;
      if (box.getBoundingClientRect().top > window.innerHeight * 0.6)
        box.scrollIntoView({ block: "start" });
      box
        .querySelector<HTMLElement>("#asn-panel")
        ?.focus({ preventScroll: true });
    });
  }
  function finished(id: string) {
    setSelected(id);
    setAction(null);
    setSaved(true);
    startTransition(() => router.refresh());
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageHeader
        title={t("roomAssignments")}
        subtitle={
          <span className="khmer-safe">
            {property &&
              [
                localName(property.name, property.nameKm, locale),
                property.place,
              ]
                .filter(Boolean)
                .join(", ") + " · "}
            {t("asnToday", { date: formatDay(view.today, locale) })}
          </span>
        }
        actions={
          <>
            {properties.length > 1 && (
              <Select
                aria-label={t("asnProperty")}
                value={property?.id}
                onChange={(event) =>
                  router.push(
                    `/${locale}/room-assignments?propertyId=${encodeURIComponent(event.target.value)}`,
                  )
                }
              >
                {properties.map((row) => (
                  <option key={row.id} value={row.id}>
                    {localName(row.name, row.nameKm, locale)}
                  </option>
                ))}
              </Select>
            )}
            {view.can.manage && (
              <Button
                className="btn-primary"
                disabled={!free.length}
                onClick={() =>
                  show(
                    room?.status === "available" ? room.id : free[0].id,
                    "moveIn",
                  )
                }
              >
                <PlusIcon aria-hidden="true" className="size-4" />
                {t("asnMoveIn")}
              </Button>
            )}
          </>
        }
      />
      {view.sample && <Alert tone="info">{t("asnSample")}</Alert>}
      {saved && <Alert tone="success">{t("asnSaved")}</Alert>}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <BillingSummaryCard
          icon={UserIcon}
          tone="info"
          label={t("asnStatus_occupied")}
          values={[String(count("occupied"))]}
        />
        <BillingSummaryCard
          icon={CheckIcon}
          tone="success"
          label={t("asnStatus_available")}
          values={[String(count("available"))]}
        />
        <BillingSummaryCard
          icon={WrenchScrewdriverIcon}
          tone="primary"
          label={t("asnStatus_maintenance")}
          values={[String(count("maintenance"))]}
        />
        <BillingSummaryCard
          icon={ClockIcon}
          tone="warning"
          label={t("asnEndingSoon")}
          values={[String(soon)]}
        />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(18rem,3fr)] xl:grid-rows-[auto_1fr]">
        <div
          className="grid grid-cols-[minmax(0,1fr)] gap-4"
          aria-busy={refreshing}
        >
          {rooms.length > 0 && (
            <div className="panel flex flex-wrap items-center justify-between gap-3 p-3">
              <div
                role="group"
                aria-label={t("asnFilter")}
                className="flex flex-wrap gap-2"
              >
                {(["all", ...statuses] as const).map((status) => (
                  <Button
                    key={status}
                    aria-pressed={filter === status}
                    className={`btn-sm h-9 ${filter === status ? "btn-primary" : ""}`}
                    onClick={() => setFilter(status)}
                  >
                    {t("asnStatus_" + status)}{" "}
                    {status === "all" ? rooms.length : count(status)}
                  </Button>
                ))}
              </div>
              <div role="group" aria-label={t("asnView")} className="join">
                {[false, true].map((value) => {
                  const Icon = value ? CalendarDaysIcon : Bars3Icon;
                  return (
                    <Button
                      key={String(value)}
                      aria-pressed={calendar === value}
                      className={`join-item btn-sm h-9 ${calendar === value ? "btn-primary" : ""}`}
                      onClick={() => setCalendar(value)}
                    >
                      <Icon aria-hidden="true" className="size-4" />
                      {t(value ? "asnViewCalendar" : "asnViewList")}
                    </Button>
                  );
                })}
              </div>
            </div>
          )}
          {!shown.length && (
            <div className="panel">
              <EmptyState>
                {t(
                  !property
                    ? "asnNoProperty"
                    : rooms.length
                      ? "asnNoRooms"
                      : "asnEmpty",
                )}
              </EmptyState>
            </div>
          )}
          {calendar && shown.length > 0 && (
            <AssignmentCalendar
              rooms={shown}
              today={view.today}
              selected={selected}
              onSelect={(id) => show(id, null)}
            />
          )}
          {!calendar &&
            floors.map((floor) => {
              const key = `${property?.id}:${floor}`;
              return (
                <FloorSection
                  key={floor}
                  rooms={rooms.filter((row) => row.floor === floor)}
                  shown={shown.filter((row) => row.floor === floor)}
                  open={!closed.includes(key)}
                  selected={selected}
                  onToggle={() => toggle(key)}
                  onSelect={(id) => show(id, null)}
                />
              );
            })}
        </div>
        <div
          ref={panel}
          // A form is taller than the window, so it scrolls with the page.
          className={`scroll-mt-20 xl:row-span-2 ${action ? "" : "xl:sticky xl:top-20"}`}
        >
          {room ? (
            <RoomPanel
              // Another room or action starts with an empty form.
              key={`${room.id}:${action}`}
              view={view}
              room={room}
              action={action}
              onAction={(next) => show(room.id, next)}
              onSaved={finished}
            />
          ) : (
            rooms.length > 0 && (
              <div className="panel">
                <EmptyState>{t("asnPick")}</EmptyState>
              </div>
            )
          )}
        </div>
        {property && (
          <section className="panel p-5">
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 className="font-semibold khmer-safe">{t("asnHistory")}</h2>
              <Link
                className="link link-primary text-sm text-primary-text no-underline hover:underline khmer-safe"
                href={`/${locale}/room-assignments/history?propertyId=${encodeURIComponent(property.id)}`}
              >
                {t("asnViewAll")}
              </Link>
            </div>
            {view.history.length ? (
              <HistoryList rows={view.history} />
            ) : (
              <p className="text-sm text-secondary-text khmer-safe">
                {t("asnNoHistory")}
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
