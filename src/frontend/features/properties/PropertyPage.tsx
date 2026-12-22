"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import type {
  PropertyDetail,
  RoomFormOptions,
} from "@/shared/types/property.types";
import { formatLedgerDate } from "@/shared/utils/ledger-text";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import {
  ArchiveBoxIcon,
  ArrowUturnLeftIcon,
  PencilSquareIcon,
  PlusIcon,
  TrashIcon,
} from "@/frontend/lib/icons";
import { rentalsKey } from "../tenants/hooks/useTenants";
import { propertiesApi } from "./api/properties.api";
import { ArchiveDialog } from "./components/ArchiveDialog";
import { DeletePropertyDialog } from "./components/DeletePropertyDialog";
import { BackLink } from "./components/BackLink";
import { FilesCard } from "./components/FilesCard";
import { ProfileCards } from "./components/ProfileCards";
import { PropertyStatusBadge } from "./components/PropertyStatusBadge";
import { PropertySummary } from "./components/PropertySummary";
import { RoomsCard } from "./components/RoomsCard";

const RoomForm = dynamic(() =>
  import("../rooms/RoomForm").then((m) => m.RoomForm),
);
const PropertyForm = dynamic(() =>
  import("./components/PropertyForm").then((m) => m.PropertyForm),
);

type Dialog = "room" | "edit" | "archive" | "delete" | null;

export function PropertyPage({
  property,
  settings,
  options,
  q,
  status,
}: {
  property: PropertyDetail;
  settings: boolean;
  options: RoomFormOptions;
  q: string;
  status: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const client = useQueryClient();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState("");
  const { can, archived } = property;
  const open = (next: Dialog) => {
    setNotice("");
    setDialog(next);
  };
  function saved(message: string) {
    setDialog(null);
    setNotice(t(property.sample ? "propDemoSaved" : message));
    if (property.sample) return;
    // The rooms and dashboard pages load their rooms again.
    client.removeQueries({ queryKey: rentalsKey });
    router.refresh();
  }
  const { profile } = property;
  const type = t("propType_" + profile.type);
  const cover = property.files.find((file) => file.kind === "cover");
  // The coordinates point at the building when there is no link.
  const map =
    profile.mapsUrl ||
    (profile.latitude &&
      `https://www.google.com/maps?q=${profile.latitude},${profile.longitude}`);
  const rows = [
    [t("propCode"), property.code],
    [t("propType"), type],
    [t("propFloors"), String(property.floors)],
    [t("propAddress"), property.address || "—"],
    [
      t("propAdded"),
      [formatLedgerDate(property.addedOn), property.addedBy]
        .filter(Boolean)
        .join(" · "),
    ],
  ];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <BackLink
        href={
          `/${locale}/${settings ? "settings/properties" : "properties"}` +
          (archived ? "?archived=1" : settings ? "?records=1" : "")
        }
        label={settings ? "propSettings" : "properties"}
      />
      <PageHeader
        title={property.name}
        subtitle={[property.code, type, property.address]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <>
            {can.addRoom && (
              <Button className="btn-primary" onClick={() => open("room")}>
                <PlusIcon aria-hidden="true" className="size-4" />
                {t("add")}
              </Button>
            )}
            {can.edit && (
              <Button
                className="border-base-300 bg-base-100"
                onClick={() => open("edit")}
              >
                <PencilSquareIcon aria-hidden="true" className="size-4" />
                {t("propEditAction")}
              </Button>
            )}
            {can.archive && (
              <Button
                className={
                  archived
                    ? "border-base-300 bg-base-100"
                    : "border-error bg-base-100 text-error-text"
                }
                onClick={() => open("archive")}
              >
                {archived ? (
                  <ArrowUturnLeftIcon aria-hidden="true" className="size-4" />
                ) : (
                  <ArchiveBoxIcon aria-hidden="true" className="size-4" />
                )}
                {t(archived ? "propRestore" : "propArchive")}
              </Button>
            )}
            {archived && can.archive && (
              <Button
                className="border-error bg-base-100 text-error-text"
                onClick={() => open("delete")}
              >
                <TrashIcon aria-hidden="true" className="size-4" />
                {t("propDelete")}
              </Button>
            )}
          </>
        }
      />
      {property.sample && <Alert tone="info">{t("propSample")}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}
      <PropertySummary property={property} />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <section aria-labelledby="property-details" className="panel min-w-0">
          <div className="flex items-center justify-between gap-3 border-b border-base-300 p-4 sm:px-5">
            <h2 id="property-details" className="text-lg khmer-safe">
              {t("propDetails")}
            </h2>
            <PropertyStatusBadge status={profile.status} archived={archived} />
          </div>
          {cover && (
            // Private file behind an access check, so not optimized.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={propertiesApi.fileUrl(property.id, cover.id)}
              alt={property.name}
              className="aspect-video w-full object-cover"
            />
          )}
          <dl className="px-4 text-sm sm:px-5">
            {rows.map(([label, value]) => (
              <div
                key={label}
                className="flex justify-between gap-6 border-b border-base-300/60 py-3 last:border-0"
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
          {map && (
            <p className="px-4 pb-4 text-sm sm:px-5">
              <a
                className="link link-primary text-primary-text khmer-safe"
                href={map}
                target="_blank"
                rel="noreferrer"
              >
                {t("propOpenMap")}
              </a>
            </p>
          )}
          {profile.description && (
            <p className="border-t border-base-300 p-4 text-sm break-words whitespace-pre-line text-secondary-text khmer-safe sm:px-5">
              {profile.description}
            </p>
          )}
        </section>
        <RoomsCard
          settings={settings}
          property={property}
          q={q}
          status={status}
          onAdd={() => open("room")}
        />
      </div>
      <ProfileCards property={property} />
      <FilesCard property={property} onSaved={saved} />
      {dialog === "room" && (
        <RoomForm
          propertyLocked
          options={options}
          onClose={() => setDialog(null)}
          onSaved={() => saved("propRoomAdded")}
        />
      )}
      {dialog === "edit" && (
        <PropertyForm
          property={property}
          onClose={() => setDialog(null)}
          onSaved={() => saved("propSaved")}
        />
      )}
      {dialog === "archive" && (
        <ArchiveDialog
          property={property}
          onClose={() => setDialog(null)}
          onSaved={() =>
            saved(archived ? "propRestoredNotice" : "propArchivedNotice")
          }
        />
      )}
      {dialog === "delete" && (
        <DeletePropertyDialog
          property={property}
          onClose={() => setDialog(null)}
          onDeleted={(result) => {
            setDialog(null);
            if (result.sample) {
              setNotice(t("propDemoSaved"));
              return;
            }
            client.removeQueries({ queryKey: rentalsKey });
            router.push(
              `/${locale}/${settings ? "settings/properties" : "properties"}?archived=1`,
            );
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
