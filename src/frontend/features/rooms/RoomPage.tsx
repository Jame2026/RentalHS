"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { RoomDetail } from "@/shared/types/property.types";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { WrenchScrewdriverIcon } from "@/frontend/lib/icons";
import {
  propertiesApi,
  propertyErrorKey,
} from "../properties/api/properties.api";
import { BackLink } from "../properties/components/BackLink";
import { rentalsKey } from "../tenants";
import { RoomStatusBadge } from "./RoomStatusBadge";
import { RoomAssets } from "./RoomAssets";
import { RoomListingCard } from "./RoomListingCard";
import type { AssetRow } from "@/shared/types/asset.types";

export function RoomPage({
  room,
  assets,
}: {
  room: RoomDetail;
  /** Equipment in this room, when the user may see it. */
  assets?: AssetRow[];
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const client = useQueryClient();
  const [notice, setNotice] = useState("");
  const save = useMutation({
    mutationFn: () => propertiesApi.maintenance(room.id, !room.maintenance),
    onMutate: () => setNotice(""),
    onSuccess: (result) => {
      setNotice(t(result.sample ? "propDemoSaved" : "roomSaved"));
      if (result.sample) return;
      client.removeQueries({ queryKey: rentalsKey });
      router.refresh();
    },
  });
  const meter = (utility: "electricity" | "water") =>
    room.meters.find((row) => row.utility === utility)?.serial ?? "—";
  const link = "link link-primary text-primary-text";
  const p = room.profile;
  const amount = (v: string | null) =>
    v == null ? "—" : v + " " + room.currency;
  const photos = [p?.coverImageUrl, ...(p?.galleryImages ?? [])].filter(
    (url): url is string => !!url,
  );
  const rows = [
    [
      t("regProperty"),
      <Link
        key="property"
        className={link}
        href={`/${locale}/properties/${encodeURIComponent(room.propertyId)}`}
      >
        {room.property}
      </Link>,
    ],
    [t("roomFloor"), room.floor],
    [t("roomType"), room.type ?? "—"],
    [t("roomCapacity"), room.capacity ?? "—"],
    [t("roomRate"), formatLedgerMoney(room.rentMinor, room.currency)],
    ...(room.contractRent
      ? [
          [
            t("roomContractRent"),
            formatLedgerMoney(
              room.contractRent.minor,
              room.contractRent.currency,
            ),
          ],
        ]
      : []),
    [
      t("propCurrentTenant"),
      room.tenant ? (
        <Link
          key="tenant"
          className={link}
          href={`/${locale}/tenants/${encodeURIComponent(room.id)}`}
        >
          {room.tenant}
        </Link>
      ) : (
        "—"
      ),
    ],
    [t("roomElectricityNumber"), meter("electricity")],
    [t("roomWaterNumber"), meter("water")],
    ...room.meters
      .filter((m) => m.value)
      .map((m) => [
        t(m.utility === "electricity" ? "roomElectric" : "roomWater"),
        [m.value, m.date].filter(Boolean).join(" · "),
      ]),
    ...(p
      ? [
          [t("roomDeposit"), amount(p.defaultDeposit)],
          [t("roomArea"), p.areaSqm ?? "—"],
          [t("roomBeds"), p.bedCount],
          [t("roomBaths"), p.bathroomCount],
          [t("roomFurnishing"), t("room_" + p.furnishingStatus)],
          [t("roomKitchen"), t(p.hasKitchen ? "roomYes" : "roomNo")],
          [t("roomBalcony"), t(p.hasBalcony ? "roomYes" : "roomNo")],
          [t("roomPowerRate"), amount(p.electricityRateOverride)],
          [t("roomWaterRate"), amount(p.waterRateOverride)],
          [t("roomTrash"), amount(p.trashFeeOverride)],
          [t("roomWifi"), amount(p.wifiFeeOverride)],
        ]
      : []),
  ] as const;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <BackLink
        href={`/${locale}/properties/${encodeURIComponent(room.propertyId)}`}
        label="roomBack"
      />
      <PageHeader
        title={t("roomTitle", { unit: room.unit })}
        subtitle={room.property}
        actions={
          <>
            {room.contractId && (
              <Link
                className="btn border-base-300 bg-base-100"
                href={`/${locale}/contracts/${encodeURIComponent(room.contractId)}`}
              >
                {t("conDetails")}
              </Link>
            )}
            {room.canSetMaintenance && (
              <Button
                className="border-base-300 bg-base-100"
                disabled={save.isPending}
                onClick={() => save.mutate()}
              >
                <WrenchScrewdriverIcon aria-hidden="true" className="size-4" />
                {t(
                  room.maintenance
                    ? "roomMaintenanceEnd"
                    : "roomMaintenanceStart",
                )}
              </Button>
            )}
          </>
        }
      />
      {room.sample && <Alert tone="info">{t("propSample")}</Alert>}
      {room.propertyArchived && (
        <Alert tone="info">{t("roomPropertyArchived")}</Alert>
      )}
      {notice && <Alert tone="success">{notice}</Alert>}
      {save.error && (
        <Alert>
          {t(propertyErrorKey(save.error, "roomMaintenanceConflict"))}
        </Alert>
      )}
      <section aria-labelledby="room-details" className="panel min-w-0">
        <div className="flex items-center justify-between gap-3 border-b border-base-300 p-4 sm:px-5">
          <h2 id="room-details" className="text-lg khmer-safe">
            {t("roomDetails")}
          </h2>
          <RoomStatusBadge status={room.status} movesIn={room.movesIn} />
        </div>
        <dl className="grid gap-x-10 px-4 text-sm sm:px-5 md:grid-cols-2">
          {rows.map(([label, value]) => (
            <div
              key={label}
              className="flex justify-between gap-6 border-b border-base-300/60 py-3"
            >
              <dt className="shrink-0 text-secondary-text khmer-safe">
                {label}
              </dt>
              <dd className="min-w-0 text-right font-semibold break-words khmer-safe">
                {value}
              </dd>
            </div>
          ))}
        </dl>
        {photos.length > 0 && (
          <div className="grid grid-cols-2 gap-3 p-5 md:grid-cols-4">
            {photos.map((url, i) => (
              <a key={i} href={url} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element -- The owner supplies external photo URLs. */}
                <img
                  className="aspect-video w-full rounded-lg object-cover"
                  src={url}
                  alt={t("roomTitle", { unit: room.unit }) + " · " + (i + 1)}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                />
              </a>
            ))}
          </div>
        )}
        {room.notes && (
          <p className="p-4 text-sm break-words whitespace-pre-line text-secondary-text khmer-safe sm:px-5">
            {room.notes}
          </p>
        )}
      </section>
      {room.canEdit && (
        <RoomListingCard
          roomId={room.id}
          locale={locale}
          initialListed={!!room.isListed}
          initialTitle={room.listingTitle ?? null}
          initialDescription={room.listingDescription ?? null}
        />
      )}
      {assets && <RoomAssets assets={assets} />}
    </div>
  );
}
