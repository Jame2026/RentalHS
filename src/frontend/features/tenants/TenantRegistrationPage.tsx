"use client";
import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { Rental } from "@/shared/schemas/room.schema";
import { canAssign } from "@/shared/utils/room";
import type { TenantPerson } from "@/shared/types/tenant-profile.types";
import type { RegistrationRoom } from "@/shared/types/tenant-registration.types";
import { useAuth } from "../../hooks/useAuth";
import { TenantRegistrationForm } from "./components/TenantRegistrationForm";
import { useTenants } from "./hooks/useTenants";

// Demo changes live in the browser, so vacancies come from there.
function demoRooms(rows: Rental[], rooms: RegistrationRoom[]) {
  return rows.filter(canAssign).map(
    (row): RegistrationRoom =>
      rooms.find((room) => room.id === row.id) ?? {
        id: row.id,
        unit: row.unit,
        rent: (
          Number(row.rentMinor) / (row.currency === "USD" ? 100 : 1)
        ).toString(),
        currency: row.currency,
        property: "",
        depositMonths: null,
        electricity: null,
        water: null,
        canRecordMoney: true,
      },
  );
}

export function TenantRegistrationPage({
  initial,
  rooms: available,
  properties,
  tenant,
}: {
  initial: Rental[];
  rooms: RegistrationRoom[];
  properties: { id: string; name: string }[];
  // Someone saved earlier without a room.
  tenant: TenantPerson | null;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { demo } = useAuth();
  const rows = useTenants(initial);
  // Fixed while the form is open: saving fills the room before the page moves.
  const [rooms] = useState(() =>
    demo ? demoRooms(rows, available) : available,
  );
  const base = `/${locale}/tenants`;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <Link className="link justify-self-start text-sm" href={base}>
        {t("tenants")}
      </Link>
      <TenantRegistrationForm
        rooms={rooms}
        properties={properties}
        tenant={tenant}
        base={base}
      />
    </div>
  );
}
